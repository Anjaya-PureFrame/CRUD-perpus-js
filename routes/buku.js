const express = require('express');
const router = express.Router();
const db = require('../config/db');

// List Buku & Search
router.get('/', async (req, res) => {
    try {
        const q = req.query.q || '';
        let query = "SELECT * FROM buku ORDER BY id_buku";
        let params = [];
        if (q) {
            query = "SELECT * FROM buku WHERE judul LIKE ? OR pengarang LIKE ? ORDER BY id_buku";
            params = [`%${q}%`, `%${q}%`];
        }
        const [rows] = await db.query(query, params);
        res.render('buku/index', { buku: rows, q, error: null, success: null });
    } catch (err) {
        console.error(err);
        res.status(500).send('Server Error');
    }
});

// Form Tambah
router.get('/tambah', (req, res) => {
    res.render('buku/form', { mode: 'tambah', buku: {}, errors: [] });
});

// Proses Tambah
router.post('/tambah', async (req, res) => {
    const { id_buku, judul, pengarang, penerbit, tahun_terbit, stok } = req.body;
    const errors = [];

    const idFormatted = id_buku.trim().toUpperCase();
    if (!/^B\d{3}$/.test(idFormatted)) {
        errors.push('ID buku harus berformat Bxxx, contoh B008.');
    }
    if (!judul.trim()) errors.push('Judul wajib diisi.');
    if (!pengarang.trim()) errors.push('Pengarang wajib diisi.');
    if (isNaN(stok) || parseInt(stok) < 0) errors.push('Stok harus bilangan bulat >= 0.');

    if (errors.length > 0) {
        return res.render('buku/form', { mode: 'tambah', buku: req.body, errors });
    }

    try {
        await db.query(
            "INSERT INTO buku (id_buku, judul, pengarang, penerbit, tahun_terbit, stok) VALUES (?, ?, ?, ?, ?, ?)",
            [idFormatted, judul, pengarang, penerbit || null, tahun_terbit || null, parseInt(stok)]
        );
        res.redirect('/buku');
    } catch (err) {
        if (err.code === 'ER_DUP_ENTRY') {
            errors.push('ID buku sudah digunakan.');
            return res.render('buku/form', { mode: 'tambah', buku: req.body, errors });
        }
        throw err;
    }
});

// Form Edit
router.get('/edit/:id', async (req, res) => {
    try {
        const [rows] = await db.query("SELECT * FROM buku WHERE id_buku = ?", [req.params.id]);
        if (rows.length === 0) return res.redirect('/buku');
        res.render('buku/form', { mode: 'edit', buku: rows[0], errors: [] });
    } catch (err) {
        console.error(err);
        res.status(500).send('Server Error');
    }
});

// Proses Edit
router.post('/edit/:id', async (req, res) => {
    const id = req.params.id;
    const { judul, pengarang, penerbit, tahun_terbit, stok } = req.body;
    const errors = [];

    if (!judul.trim()) errors.push('Judul wajib diisi.');
    if (!pengarang.trim()) errors.push('Pengarang wajib diisi.');
    if (isNaN(stok) || parseInt(stok) < 0) errors.push('Stok harus bilangan bulat >= 0.');

    if (errors.length > 0) {
        return res.render('buku/form', { mode: 'edit', buku: { id_buku: id, judul, pengarang, penerbit, tahun_terbit, stok }, errors });
    }

    try {
        await db.query(
            "UPDATE buku SET judul = ?, pengarang = ?, penerbit = ?, tahun_terbit = ?, stok = ? WHERE id_buku = ?",
            [judul, pengarang, penerbit || null, tahun_terbit || null, parseInt(stok), id]
        );
        res.redirect('/buku');
    } catch (err) {
        console.error(err);
        res.status(500).send('Server Error');
    }
});

// Hapus Buku
router.post('/hapus/:id', async (req, res) => {
    try {
        await db.query("DELETE FROM buku WHERE id_buku = ?", [req.params.id]);
        res.redirect('/buku');
    } catch (err) {
        if (err.errno === 1451) {
            // Foreign key constraint violation
            const [rows] = await db.query("SELECT * FROM buku ORDER BY id_buku");
            return res.render('buku/index', { buku: rows, q: '', error: 'Buku tidak dapat dihapus karena memiliki riwayat peminjaman.', success: null });
        }
        throw err;
    }
});

module.exports = router;
