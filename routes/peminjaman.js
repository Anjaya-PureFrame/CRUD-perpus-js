const express = require('express');
const router = express.Router();
const db = require('../config/db');

// List Peminjaman
router.get('/', async (req, res) => {
    try {
        const status = req.query.status || '';
        let query = `
            SELECT p.id_pinjam, a.nama, b.judul, p.tgl_pinjam, p.tgl_kembali, p.status,
                   CASE WHEN p.status = 'dipinjam'
                        THEN GREATEST(DATEDIFF(CURDATE(), p.tgl_pinjam) - 7, 0)
                        ELSE 0 END AS hari_terlambat
            FROM peminjaman p
            INNER JOIN anggota a ON a.id_anggota = p.id_anggota
            INNER JOIN buku b    ON b.id_buku    = p.id_buku
        `;
        let params = [];
        if (status === 'dipinjam' || status === 'kembali') {
            query += " WHERE p.status = ?";
            params.push(status);
        }
        query += " ORDER BY p.tgl_pinjam DESC, p.id_pinjam DESC";

        const [rows] = await db.query(query, params);
        res.render('peminjaman/index', { peminjaman: rows, status, error: null });
    } catch (err) {
        console.error(err);
        res.status(500).send('Server Error');
    }
});

// Form Tambah Peminjaman
router.get('/tambah', async (req, res) => {
    try {
        const [anggota] = await db.query("SELECT id_anggota, nama FROM anggota ORDER BY id_anggota");
        const [buku] = await db.query("SELECT id_buku, judul, stok FROM buku WHERE stok > 0 ORDER BY judul");
        const today = new Date().toISOString().split('T')[0];
        res.render('peminjaman/tambah', { anggota, buku, errors: [], data: { tgl_pinjam: today } });
    } catch (err) {
        console.error(err);
        res.status(500).send('Server Error');
    }
});

// Proses Tambah Peminjaman
router.post('/tambah', async (req, res) => {
    const { id_anggota, id_buku, tgl_pinjam } = req.body;
    const errors = [];

    if (!id_anggota || !id_buku) errors.push('Anggota dan buku wajib dipilih.');

    if (errors.length > 0) {
        const [anggota] = await db.query("SELECT id_anggota, nama FROM anggota ORDER BY id_anggota");
        const [buku] = await db.query("SELECT id_buku, judul, stok FROM buku WHERE stok > 0 ORDER BY judul");
        return res.render('peminjaman/tambah', { anggota, buku, errors, data: req.body });
    }

    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();

        const [bukuRows] = await conn.query("SELECT stok FROM buku WHERE id_buku = ? FOR UPDATE", [id_buku]);
        if (bukuRows.length === 0 || bukuRows[0].stok < 1) {
            throw new Error('Stok buku habis atau buku tidak ditemukan.');
        }

        await conn.query(
            "INSERT INTO peminjaman (id_anggota, id_buku, tgl_pinjam, status) VALUES (?, ?, ?, 'dipinjam')",
            [id_anggota, id_buku, tgl_pinjam]
        );

        await conn.query("UPDATE buku SET stok = stok - 1 WHERE id_buku = ?", [id_buku]);

        await conn.commit();
        conn.release();
        res.redirect('/peminjaman');
    } catch (err) {
        await conn.rollback();
        conn.release();
        const [anggota] = await db.query("SELECT id_anggota, nama FROM anggota ORDER BY id_anggota");
        const [buku] = await db.query("SELECT id_buku, judul, stok FROM buku WHERE stok > 0 ORDER BY judul");
        res.render('peminjaman/tambah', { anggota, buku, errors: [err.message], data: req.body });
    }
});

// Kembalikan Buku
router.post('/kembalikan/:id', async (req, res) => {
    const id = req.params.id;
    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();

        const [rows] = await conn.query("SELECT id_buku, status FROM peminjaman WHERE id_pinjam = ? FOR UPDATE", [id]);
        if (rows.length === 0 || rows[0].status !== 'dipinjam') {
            throw new Error('Transaksi tidak ditemukan atau sudah dikembalikan.');
        }

        const id_buku = rows[0].id_buku;

        await conn.query("UPDATE peminjaman SET status = 'kembali', tgl_kembali = CURDATE() WHERE id_pinjam = ?", [id]);
        await conn.query("UPDATE buku SET stok = stok + 1 WHERE id_buku = ?", [id_buku]);

        await conn.commit();
        conn.release();
        res.redirect('/peminjaman');
    } catch (err) {
        await conn.rollback();
        conn.release();
        res.status(500).send(err.message);
    }
});

// Hapus Transaksi
router.post('/hapus/:id', async (req, res) => {
    const id = req.params.id;
    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();

        const [rows] = await conn.query("SELECT id_buku, status FROM peminjaman WHERE id_pinjam = ? FOR UPDATE", [id]);
        if (rows.length > 0 && rows[0].status === 'dipinjam') {
            await conn.query("UPDATE buku SET stok = stok + 1 WHERE id_buku = ?", [rows[0].id_buku]);
        }
        await conn.query("DELETE FROM peminjaman WHERE id_pinjam = ?", [id]);

        await conn.commit();
        conn.release();
        res.redirect('/peminjaman');
    } catch (err) {
        await conn.rollback();
        conn.release();
        res.status(500).send('Server Error');
    }
});

module.exports = router;
