console.log("app.js підключено");

const API_URL = "https://openlibrary.org/search.json?q=";
const STORAGE_KEY = "tracker_books_v2";
const MIGRATION_FLAG = "tracker_books_migrated_v2";
const DB_NAME = "BooksDB";
const DB_VERSION = 2;
const STORE_NAME = "books";

const defaultBooks = [
  {
    id: 1,
    title: "Алхімік",
    author: "Пауло Коельо",
    status: "прочитано",
    rating: 5,
  },
  {
    id: 2,
    title: "1984",
    author: "Джордж Оруелл",
    status: "читаю",
    rating: 5,
  },
  {
    id: 3,
    title: "Гордість та упередження",
    author: "Джейн Остін",
    status: "в планах",
    rating: 5,
  },
  {
    id: 4,
    title: "Маленький принц",
    author: "Антуан де Сент-Екзюпері",
    status: "прочитано",
    rating: 3,
  },
  {
    id: 5,
    title: "Великий Гетсбі",
    author: "Френсіс Скотт Фіцджеральд",
    status: "в планах",
    rating: 4,
  },
  {
    id: 6,
    title: "451 градус за Фаренгейтом",
    author: "Рей Бредбері",
    status: "прочитано",
    rating: 4,
  },
];

let books = [];

const listContainer = document.querySelector("#books-list");
const booksCount = document.querySelector("#books-count");
const readCount = document.querySelector("#read-count");
const readingCount = document.querySelector("#reading-count");
const plannedCount = document.querySelector("#planned-count");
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

function saveToLocalStorage(items) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
}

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
      if (db.objectStoreNames.contains(STORE_NAME)) {
        db.deleteObjectStore(STORE_NAME);
      }
      db.createObjectStore(STORE_NAME, { keyPath: "id" });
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

function showDBError(message) {
  if (dbErrorContainer && dbErrorText) {
    dbErrorText.textContent = message;
    dbErrorContainer.style.display = "flex";
  }
}

async function initApp() {
  try {
    let dbBooks = await getAllBooksFromDB();
    const isMigrated = localStorage.getItem(MIGRATION_FLAG) === "true";

    if (dbBooks.length === 0 && !isMigrated) {
      const localBooks = loadFromLocalStorage();
      const sourceBooks = localBooks.length > 0 ? localBooks : defaultBooks;

      for (const book of sourceBooks) {
        const bookWithId = {
          id: book.id || Date.now() + Math.random(),
          title: book.title,
          author: book.author,
          status: book.status || "в планах",
          rating: Number(book.rating) || 5,
        };
        await saveBookToDB(bookWithId);
      }

      localStorage.setItem(MIGRATION_FLAG, "true");
      saveToLocalStorage(sourceBooks);
      dbBooks = await getAllBooksFromDB();
    }

    books = dbBooks;
    applyFilterAndRender();
  } catch (error) {
    console.error("Помилка доступу до IndexedDB:", error);
    showDBError(
      "Не вдалося відкрити локальну базу даних IndexedDB. Використовується резервне сховище.",
    );

    const localBooks = loadFromLocalStorage();
    books = localBooks.length > 0 ? localBooks : defaultBooks;
    applyFilterAndRender();
  }
}

function applyFilterAndRender() {
  const filterValue = statusFilter ? statusFilter.value : "all";
  let filtered = books;

  if (filterValue !== "all") {
    filtered = books.filter((b) => b.status === filterValue);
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

    const rating = document.createElement("p");
    rating.textContent = `Рейтинг: ${"★".repeat(book.rating)} (${book.rating}/5)`;

    const statusWrapper = document.createElement("p");
    statusWrapper.textContent = "Статус: ";

    const statusBadge = document.createElement("span");
    statusBadge.classList.add("status");

    const statusSelect = document.createElement("select");
    statusSelect.classList.add("status-select");
    statusSelect.dataset.id = book.id;

    statusSelect.innerHTML = `
      <option value="прочитано" ${book.status === "прочитано" ? "selected" : ""}>Прочитано</option>
      <option value="читаю" ${book.status === "читаю" ? "selected" : ""}>Читаю</option>
      <option value="в планах" ${book.status === "в планах" ? "selected" : ""}>В планах</option>
    `;

    if (book.status === "прочитано") {
      statusBadge.classList.add("status-read");
    } else if (book.status === "читаю") {
      statusBadge.classList.add("status-reading");
      bookCard.classList.add("unread");
    } else {
      statusBadge.classList.add("status-planned");
      bookCard.classList.add("planned");
    }

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.classList.add("delete-btn");
    deleteBtn.dataset.id = book.id;
    deleteBtn.textContent = "Видалити";

    statusWrapper.append(statusBadge, statusSelect);
    bookCard.append(title, author, rating, statusWrapper, deleteBtn);
    listContainer.append(bookCard);
  });

  // Оновлення статистики читання
  const totalBooks = books.length;
  const readTotal = books.filter((b) => b.status === "прочитано").length;
  const readingTotal = books.filter((b) => b.status === "читаю").length;
  const plannedTotal = books.filter((b) => b.status === "в планах").length;

  booksCount.textContent = `Загальна кількість книг: ${totalBooks}`;
  if (readCount) readCount.textContent = `Прочитано книг: ${readTotal}`;
  if (readingCount) readingCount.textContent = `Читаю зараз: ${readingTotal}`;
  if (plannedCount) plannedCount.textContent = `В планах: ${plannedTotal}`;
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
        status: "в планах",
        rating: 5,
      };
    });

    renderBooks(formattedBooks);
  } catch (error) {
    if (error.message === "За вашим запитом нічого не знайдено.") {
      showError(error.message);
    } else {
      showError("Не вдалося завантажити дані. Спробуйте пізніше.");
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

if (statusFilter) {
  statusFilter.addEventListener("change", () => {
    applyFilterAndRender();
  });
}

// Оновлення статусу книги
listContainer.addEventListener("change", async (event) => {
  if (event.target.classList.contains("status-select")) {
    const bookId = Number(event.target.dataset.id);
    const newStatus = event.target.value;

    const targetBook = books.find((b) => b.id === bookId);
    if (targetBook) {
      targetBook.status = newStatus;

      saveToLocalStorage(books);
      try {
        await saveBookToDB(targetBook);
        books = await getAllBooksFromDB();
      } catch (error) {
        console.error("Помилка оновлення статусу в IndexedDB:", error);
      }

      applyFilterAndRender();
    }
  }
});

// Видалення книги
listContainer.addEventListener("click", async (event) => {
  if (event.target.classList.contains("delete-btn")) {
    const bookId = Number(event.target.dataset.id);

    books = books.filter((b) => b.id !== bookId);
    saveToLocalStorage(books);

    try {
      await deleteBookFromDB(bookId);
      books = await getAllBooksFromDB();
    } catch (error) {
      console.error("Помилка видалення книги з IndexedDB:", error);
    }

    applyFilterAndRender();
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
  const ratingInput = document.querySelector("#rating");

  const newBook = {
    id: Date.now(),
    title: titleInput.value.trim(),
    author: authorInput.value.trim(),
    status: statusInput.value,
    rating: Number(ratingInput.value),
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
