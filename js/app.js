console.log("app.js підключено");

const API_URL = "https://openlibrary.org/search.json?q=";
const STORAGE_KEY = "tracker_books_v3";
const MIGRATION_FLAG = "tracker_books_migrated_v3";
const DB_NAME = "BooksDB";
const DB_VERSION = 3;
const STORE_NAME = "books";

const defaultBooks = [
  {
    id: 1,
    title: "Алхімік",
    author: "Пауло Коельо",
    status: "прочитано",
    rating: 5,
    currentPage: 208,
    totalPages: 208,
  },
  {
    id: 2,
    title: "1984",
    author: "Джордж Оруелл",
    status: "читаю",
    rating: 5,
    currentPage: 145,
    totalPages: 328,
  },
  {
    id: 3,
    title: "Гордість та упередження",
    author: "Джейн Остін",
    status: "в планах",
    rating: 5,
    currentPage: 0,
    totalPages: 432,
  },
  {
    id: 4,
    title: "Маленький принц",
    author: "Антуан де Сент-Екзюпері",
    status: "прочитано",
    rating: 3,
    currentPage: 96,
    totalPages: 96,
  },
  {
    id: 5,
    title: "Великий Гетсбі",
    author: "Френсіс Скотт Фіцджеральд",
    status: "в планах",
    rating: 4,
    currentPage: 0,
    totalPages: 218,
  },
  {
    id: 6,
    title: "451 градус за Фаренгейтом",
    author: "Рей Бредбері",
    status: "прочитано",
    rating: 4,
    currentPage: 256,
    totalPages: 256,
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

// Обчислення відсотка прочитаних сторінок
function calculateProgressPercent(currentPage, totalPages) {
  if (!totalPages || totalPages <= 0) return 0;
  const percent = Math.round((currentPage / totalPages) * 100);
  return Math.min(100, Math.max(0, percent));
}

// Оновлення статистики читання
function updateStatistics() {
  const totalBooks = books.length;
  const readTotal = books.filter((b) => b.status === "прочитано").length;
  const readingTotal = books.filter((b) => b.status === "читаю").length;
  const plannedTotal = books.filter((b) => b.status === "в планах").length;

  booksCount.textContent = `Загальна кількість книг: ${totalBooks}`;
  if (readCount) readCount.textContent = `Прочитано книг: ${readTotal}`;
  if (readingCount) readingCount.textContent = `Читаю зараз: ${readingTotal}`;
  if (plannedCount) plannedCount.textContent = `В планах: ${plannedTotal}`;
}

// Застосування візуальних класів картки та кольорового індикатора статусу
function applyCardStatusStyles(cardElement, badgeElement, status) {
  cardElement.classList.remove("unread", "planned");
  badgeElement.classList.remove(
    "status-read",
    "status-reading",
    "status-planned",
  );

  if (status === "прочитано") {
    badgeElement.classList.add("status-read");
  } else if (status === "читаю") {
    badgeElement.classList.add("status-reading");
    cardElement.classList.add("unread");
  } else {
    badgeElement.classList.add("status-planned");
    cardElement.classList.add("planned");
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

    applyCardStatusStyles(bookCard, statusBadge, book.status);

    // --- Блок прогресу читання (CSS-анімація width) ---
    const totalPages = Number(book.totalPages) || 100;
    const currentPage = Number(book.currentPage) || 0;
    const percent = calculateProgressPercent(currentPage, totalPages);

    const progressContainer = document.createElement("div");
    progressContainer.classList.add("reading-progress");

    progressContainer.innerHTML = `
      <div class="progress-header">
        <span class="progress-text">Сторінка <strong>${currentPage}</strong> із ${totalPages}</span>
        <span class="progress-percent">${percent}%</span>
      </div>
      <div class="progress-track">
        <div class="progress-fill ${percent === 100 ? "is-complete" : ""}"></div>
      </div>
      <div class="progress-controls">
        <input 
          type="number" 
          class="progress-input" 
          data-id="${book.id}" 
          min="0" 
          max="${totalPages}" 
          value="${currentPage}" 
          aria-label="Поточна сторінка"
        />
        <button type="button" class="page-btn add-pages-btn" data-id="${book.id}">+10 стор.</button>
      </div>
    `;

    const fillEl = progressContainer.querySelector(".progress-fill");
    requestAnimationFrame(() => {
      fillEl.style.width = `${percent}%`;
    });

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.classList.add("delete-btn");
    deleteBtn.dataset.id = book.id;
    deleteBtn.textContent = "Видалити";

    statusWrapper.append(statusBadge, statusSelect);
    bookCard.append(
      title,
      author,
      rating,
      statusWrapper,
      progressContainer,
      deleteBtn,
    );
    listContainer.append(bookCard);
  });

  updateStatistics();
}

// Плавне оновлення прогресу конкретної книги без повного перерендеру списку
async function updateBookProgress(bookId, rawPage, cardElement) {
  const targetBook = books.find((b) => b.id === bookId);
  if (!targetBook) return;

  const total = Number(targetBook.totalPages) || 100;
  // Обмежуємо значення в межах [0, totalPages]
  const clampedPage = Math.min(total, Math.max(0, Number(rawPage) || 0));
  targetBook.currentPage = clampedPage;

  // Автоматично змінюємо статус книги в обидва боки залежно від прогресу
  if (clampedPage === total) {
    targetBook.status = "прочитано";
  } else if (clampedPage === 0) {
    targetBook.status = "в планах";
  } else {
    targetBook.status = "читаю";
  }

  const percent = calculateProgressPercent(clampedPage, total);

  // 1. Оновлюємо DOM конкретної картки (спрацьовує CSS transition та змінюється стиль картки)
  const fillEl = cardElement.querySelector(".progress-fill");
  const textEl = cardElement.querySelector(".progress-text");
  const percentEl = cardElement.querySelector(".progress-percent");
  const inputEl = cardElement.querySelector(".progress-input");
  const selectEl = cardElement.querySelector(".status-select");
  const badgeEl = cardElement.querySelector(".status");

  if (fillEl) {
    fillEl.style.width = `${percent}%`;
    fillEl.classList.toggle("is-complete", percent === 100);
  }
  if (textEl) {
    textEl.innerHTML = `Сторінка <strong>${clampedPage}</strong> із ${total}`;
  }
  if (percentEl) percentEl.textContent = `${percent}%`;
  if (inputEl) inputEl.value = clampedPage;
  if (selectEl) selectEl.value = targetBook.status;
  if (badgeEl) {
    applyCardStatusStyles(cardElement, badgeEl, targetBook.status);
  }

  updateStatistics();

  // 2. Зберігаємо оновлені дані в localStorage та IndexedDB
  saveToLocalStorage(books);
  try {
    await saveBookToDB(targetBook);
  } catch (error) {
    console.error("Помилка збереження прогресу в IndexedDB:", error);
  }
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
        currentPage: 0,
        totalPages: doc.number_of_pages_median || 250,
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
          currentPage: Number(book.currentPage) || 0,
          totalPages: Number(book.totalPages) || 300,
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

// --- Обробники подій ---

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

// Оновлення статусу книги та введення конкретної сторінки вручну
listContainer.addEventListener("change", async (event) => {
  const bookId = Number(event.target.dataset.id);

  if (event.target.classList.contains("status-select")) {
    const newStatus = event.target.value;
    const targetBook = books.find((b) => b.id === bookId);

    if (targetBook) {
      targetBook.status = newStatus;

      // Синхронізуємо сторінки при ручній зміні статусу
      if (newStatus === "прочитано") {
        targetBook.currentPage = targetBook.totalPages || 100;
      } else if (newStatus === "в планах") {
        targetBook.currentPage = 0;
      } else if (
        newStatus === "читаю" &&
        targetBook.currentPage >= targetBook.totalPages
      ) {
        targetBook.currentPage = Math.max(
          0,
          (targetBook.totalPages || 100) - 1,
        );
      }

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

  if (event.target.classList.contains("progress-input")) {
    const card = event.target.closest(".card");
    updateBookProgress(bookId, event.target.value, card);
  }
});

// Видалення книги та швидке додавання +10 сторінок
listContainer.addEventListener("click", async (event) => {
  const bookId = Number(event.target.dataset.id);

  if (event.target.classList.contains("delete-btn")) {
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

  if (event.target.classList.contains("add-pages-btn")) {
    const targetBook = books.find((b) => b.id === bookId);
    const card = event.target.closest(".card");
    if (targetBook && card) {
      updateBookProgress(bookId, (targetBook.currentPage || 0) + 10, card);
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
  const ratingInput = document.querySelector("#rating");
  const totalPagesInput = document.querySelector("#total-pages");
  const currentPageInput = document.querySelector("#current-page");

  const totalPages = Math.max(1, Number(totalPagesInput.value) || 100);
  // Якщо статус "прочитано", одразу ставимо 100% сторінок
  const currentPage =
    statusInput.value === "прочитано"
      ? totalPages
      : Math.min(totalPages, Math.max(0, Number(currentPageInput.value) || 0));

  const newBook = {
    id: Date.now(),
    title: titleInput.value.trim(),
    author: authorInput.value.trim(),
    status: statusInput.value,
    rating: Number(ratingInput.value),
    currentPage,
    totalPages,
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
