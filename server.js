const express = require("express");
const path = require("path");

const app = express();
const PORT = 3000;

// Локальний каталог книг для серверного API
const serverBooks = [
  {
    id: 1,
    title: "Три мушкетери",
    author: "Александр Дюма",
    status: "прочитано",
    rating: 5,
    currentPage: 768,
    totalPages: 768,
  },
  {
    id: 2,
    title: "Собор Паризької Богоматері",
    author: "Віктор Гюґо",
    status: "прочитано",
    rating: 5,
    currentPage: 544,
    totalPages: 544,
  },
  {
    id: 3,
    title: "Пігмаліон",
    author: "Бернард Шоу",
    status: "читаю",
    rating: 4,
    currentPage: 120,
    totalPages: 384,
  },
  {
    id: 4,
    title: "Діти капітана Гранта",
    author: "Жуль Верн",
    status: "в планах",
    rating: 5,
    currentPage: 0,
    totalPages: 576,
  },
  {
    id: 5,
    title: "Четверте крило",
    author: "Ребекка Яррос",
    status: "в планах",
    rating: 5,
    currentPage: 0,
    totalPages: 528,
  },
  {
    id: 6,
    title: "Залізне полум'я",
    author: "Ребекка Яррос",
    status: "в планах",
    rating: 5,
    currentPage: 0,
    totalPages: 736,
  },
  {
    id: 7,
    title: "Оніксовий шторм",
    author: "Ребекка Яррос",
    status: "в планах",
    rating: 5,
    currentPage: 0,
    totalPages: 640,
  },
];

// Роздача статичних файлів клієнтської частини з теки public
app.use(express.static(path.join(__dirname, "public")));

// Ендпоінт отримання всього каталогу книг (або фільтрації за параметром query)
app.get("/api/books", (req, res) => {
  const query = (req.query.q || "").trim().toLowerCase();

  if (!query) {
    return res.status(200).json(serverBooks);
  }

  const filtered = serverBooks.filter(
    (book) =>
      book.title.toLowerCase().includes(query) ||
      book.author.toLowerCase().includes(query),
  );

  res.status(200).json(filtered);
});

// Ендпоінт отримання конкретної книги за її id або повернення помилки 404
app.get("/api/books/:id", (req, res) => {
  const book = serverBooks.find((b) => String(b.id) === String(req.params.id));

  if (!book) {
    return res
      .status(404)
      .json({ error: `Книгу з id ${req.params.id} не знайдено` });
  }

  res.status(200).json(book);
});

// Запуск HTTP-сервера на вказаному порту
app.listen(PORT, () => {
  console.log(`Сервер запущено на http://localhost:${PORT}`);
});
