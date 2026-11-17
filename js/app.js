console.log("app.js підключено");

const API_URL = "https://openlibrary.org/search.json?q=";
const STORAGE_KEY = "tracker_books";
const MIGRATION_FLAG = "tracker_books_migrated";
const DB_NAME = "BooksDB";
const DB_VERSION = 1;
const STORE_NAME = "books";

const defaultBooks = [
  {
    id: 1,
    title: "Алхімік",
    pages: 160,
    finished: true,
    author: "Пауло Коельо",
  },
  {
    id: 2,
    title: "1984",
    pages: 328,
    finished: false,
    author: "Джордж Оруелл",
  },
  {
    id: 3,
    title: "Гордість та упередження",
    pages: 424,
    finished: false,
    author: "Джейн Остін",
  },
  {
    id: 4,
    title: "Маленький принц",
    pages: 96,
    finished: true,
    author: "Антуан де Сент-Екзюпері",
  },
  {
    id: 5,
    title: "Великий Гетсбі",
    pages: 180,
    finished: false,
    author: "Френсіс Скотт Фіцджеральд",
  },
  {
    id: 6,
    title: "451 градус за Фаренгейтом",
    pages: 249,
    finished: true,
    author: "Рей Бредбері",
  },
];

let books = [];

const listContainer = document.querySelector("#books-list");
const booksCount = document.querySelector("#books-count");
const readingCount = document.querySelector("#reading-count");
const readCount = document.querySelector("#read-count");
const form = document.querySelector("#add-book-form");
const authorInput = document.querySelector("#author");
const searchInput = document.querySelector("#search-input");
const searchButton = document.querySelector("#search-button");
const loadingIndicator = document.querySelector("#loading-indicator");
const errorContainer = document.querySelector("#error-container");
const errorText = document.querySelector("#error-text");
const retryButton = document.querySelector("#retry-button");
const statusFilter = document.querySelector("#status-filter");
const dbErrorContainer = document.querySelector("#db-error");
const dbErrorText = document.querySelector("#db-error-text");

// Збереження масиву книг у localStorage у вигляді JSON-рядка
function saveToLocalStorage(items) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
}

// Зчитування книг із localStorage із захистом від пошкоджених даних
function loadFromLocalStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (error) {
    console.error("Пошкоджені дані в localStorage:", error);
    return [];
  }
}

// Відкриття бази даних IndexedDB та створення object store "books" з keyPath "id"
function openDB() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      reject(new Error("Ваш браузер не підтримує IndexedDB."));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// Додавання або оновлення книги в IndexedDB
async function saveBookToDB(book) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(book);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// Отримання всіх книг із сховища IndexedDB
async function getAllBooksFromDB() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const request = tx.objectStore(STORE_NAME).getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// Видалення книги за її id з IndexedDB
async function deleteBookFromDB(id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// Виведення помилки роботи з БД користувачу
function showDBError(message) {
  if (dbErrorContainer && dbErrorText) {
    dbErrorText.textContent = message;
    dbErrorContainer.style.display = "flex";
  }
}

//Міграція та ініціалізація даних
async function initApp() {
  try {
    let dbBooks = await getAllBooksFromDB();
    const isMigrated = localStorage.getItem(MIGRATION_FLAG) === "true";

    if (dbBooks.length === 0 && !isMigrated) {
      const localBooks = loadFromLocalStorage();
      const sourceBooks = localBooks.length > 0 ? localBooks : defaultBooks;

      for (const book of sourceBooks) {
        const bookWithId = {
          ...book,
          id: book.id || Date.now() + Math.random(),
        };
        await saveBookToDB(bookWithId);
      }

      localStorage.setItem(MIGRATION_FLAG, "true");
      saveToLocalStorage(sourceBooks);
      dbBooks = await getAllBooksFromDB();
    }

    books = dbBooks;
    applyFilterAndRender();

    const readPages = finishedBooksPages(books);
    console.log(`Загальна кількість сторінок прочитаних книг: ${readPages}`);
  } catch (error) {
    console.error("Помилка доступу до IndexedDB:", error);
    showDBError(
      "Не вдалося відкрити локальну базу даних IndexedDB (можливо, увімкнено приватний режим). Використовується резервне сховище.",
    );

    const localBooks = loadFromLocalStorage();
    books = localBooks.length > 0 ? localBooks : defaultBooks;
    applyFilterAndRender();
  }
}

function finishedBooksPages(booksList) {
  let totalPages = 0;

  for (const book of booksList) {
    if (book.finished === true) {
      totalPages += book.pages;
    }
  }

  return totalPages;
}

const pagesPerDay = (pages, days) => Math.round(pages / days);

// Фільтрація масиву з IndexedDB перед рендером
function applyFilterAndRender() {
  const filterValue = statusFilter ? statusFilter.value : "all";
  let filtered = books;

  if (filterValue === "read") {
    filtered = books.filter((b) => b.finished === true);
  } else if (filterValue === "reading") {
    filtered = books.filter((b) => b.finished === false);
  }

  renderBooks(filtered);
}

function renderBooks(booksArray) {
  listContainer.innerHTML = "";

  booksArray.forEach((book) => {
    const bookCard = document.createElement("article");
    bookCard.classList.add("card");

    const title = document.createElement("h3");
    title.textContent = book.title;

    const author = document.createElement("p");
    author.textContent = `Автор: ${book.author}`;

    const statusWrapper = document.createElement("p");
    statusWrapper.textContent = "Статус: ";

    const statusBadge = document.createElement("span");
    statusBadge.classList.add("status");

    const statusSelect = document.createElement("select");
    statusSelect.classList.add("status-select");

    statusSelect.dataset.id = book.id;

    statusSelect.innerHTML = `
      <option value="true" ${book.finished ? "selected" : ""}>Прочитано</option>
      <option value="false" ${!book.finished ? "selected" : ""}>Читаю</option>
    `;

    if (book.finished) {
      statusBadge.classList.add("status-read");
    } else {
      statusBadge.classList.add("status-reading");
      bookCard.classList.add("unread");
    }

    statusWrapper.append(statusBadge, statusSelect);
    bookCard.append(title, author, statusWrapper);
    listContainer.append(bookCard);
  });

  const totalBooks = books.length;
  const finishedTotal = books.filter((b) => b.finished === true).length;
  const readingTotal = totalBooks - finishedTotal;

  booksCount.textContent = `Загальна кількість книг: ${totalBooks}`;
  if (readingCount) readingCount.textContent = `Читаю зараз: ${readingTotal}`;
  if (readCount) readCount.textContent = `Прочитано книг: ${finishedTotal}`;
}

function showLoading(isLoading) {
  loadingIndicator.style.display = isLoading ? "block" : "none";
}

function showError(message) {
  if (errorText) errorText.textContent = message;
  errorContainer.style.display = message ? "flex" : "none";
}

async function loadData(query) {
  showLoading(true);
  showError("");
  listContainer.innerHTML = "";

  try {
    const response = await fetch(`${API_URL}${encodeURIComponent(query)}`);

    if (!response.ok) throw new Error(`Помилка сервера: ${response.status}`);

    const data = await response.json();

    if (!data.docs || data.docs.length === 0)
      throw new Error("За вашим запитом нічого не знайдено.");

    const formattedBooks = data.docs.map((doc, idx) => {
      return {
        id: Date.now() + idx,
        title: doc.title,
        author: doc.author_name ? doc.author_name[0] : "Невідомий автор",
        pages: doc.first_publish_year || 0,
        finished: false,
      };
    });

    renderBooks(formattedBooks);
  } catch (error) {
    if (error.message === "За вашим запитом нічого не знайдено.") {
      showError(error.message);
    } else {
      showError("Не вдалося завантажити дані. спробуйте пізніше.");
    }
    console.error("Деталі помилки:", error);
  } finally {
    showLoading(false);
  }
}

searchButton.addEventListener("click", () => {
  const query = searchInput.value.trim();
  if (query) {
    loadData(query);
  } else {
    showError("Будь ласка, введіть назву книги для пошуку.");
  }
});

retryButton.addEventListener("click", () => {
  const query = searchInput.value.trim();
  if (query) {
    loadData(query);
  }
});

// Фільтрація списку при зміні селекта фільтра
if (statusFilter) {
  statusFilter.addEventListener("change", () => {
    applyFilterAndRender();
  });
}

// Зміна статусу книги
listContainer.addEventListener("change", async (event) => {
  if (event.target.classList.contains("status-select")) {
    const bookId = Number(event.target.dataset.id);
    const newStatus = event.target.value === "true";

    const targetBook = books.find((b) => b.id === bookId);
    if (targetBook) {
      targetBook.finished = newStatus;

      saveToLocalStorage(books);
      try {
        await saveBookToDB(targetBook);
        books = await getAllBooksFromDB();
      } catch (error) {
        console.error("Помилка оновлення статусу в IndexedDB:", error);
      }

      applyFilterAndRender();
      const finishedPages = finishedBooksPages(books);
      console.log(
        `Загальна кількість сторінок прочитаних книг: ${finishedPages}`,
      );
    }
  }
});

authorInput.addEventListener("input", () => {
  if (authorInput.validity.patternMismatch) {
    authorInput.setCustomValidity("Введіть коректне ім'я автора (без цифр)");
  } else {
    authorInput.setCustomValidity("");
  }
});

// Додавання нової книги через форму
form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const titleInput = document.querySelector("#title");
  const statusInput = document.querySelector("#status");
  const pagesInput = document.querySelector("#pages");

  const newBook = {
    id: Date.now(),
    title: titleInput.value.trim(),
    author: authorInput.value.trim(),
    finished: statusInput.value === "true",
    pages: Number(pagesInput.value),
  };

  books.push(newBook);
  saveToLocalStorage(books);

  try {
    await saveBookToDB(newBook);
    books = await getAllBooksFromDB();
  } catch (error) {
    console.error("Помилка збереження книги в IndexedDB:", error);
  }

  applyFilterAndRender();
  form.reset();
});

// Запуск застосунку
initApp();
