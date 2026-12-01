const express = require('express');
const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.urlencoded({ extended: true }));
app.use(express.static('public'));
app.set('view engine', 'ejs');

// Routes
const bukuRouter = require('./routes/buku');
const peminjamanRouter = require('./routes/peminjaman');

app.use('/buku', bukuRouter);
app.use('/peminjaman', peminjamanRouter);

app.get('/', (req, res) => {
    res.redirect('/buku');
});

app.listen(PORT, () => {
    console.log(`Server berjalan di http://localhost:${PORT}`);
});
