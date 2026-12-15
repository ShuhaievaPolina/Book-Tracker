console.log("app.js підключено");

const API_URL = "/api/books";
const STORAGE_KEY = "tracker_books_v3";
const MIGRATION_FLAG = "tracker_books_migrated_v3";
const DB_NAME = "BooksDB";
const DB_VERSION = 3;
const STORE_NAME = "books";
const VALID_STATUSES = ["читаю", "прочитано", "в планах"];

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
let dbErrorMessage = "";

const appContainer = document.querySelector("#app");
const booksCount = document.querySelector("#books-count");
const readCount = document.querySelector("#read-count");
const readingCount = document.querySelector("#reading-count");
const plannedCount = document.querySelector("#planned-count");

// Збереження списку книг у localStorage
function saveToLocalStorage(items) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
}

// Завантаження списку книг із localStorage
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

// Відображення повідомлення про помилку доступу до IndexedDB
function showDBError(message, dbErrorContainer, dbErrorText) {
  if (dbErrorContainer && dbErrorText) {
    dbErrorText.textContent = message;
    dbErrorContainer.style.display = message ? "flex" : "none";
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

  if (booksCount)
    booksCount.textContent = `Загальна кількість книг: ${totalBooks}`;
  if (readCount) readCount.textContent = `Прочитано книг: ${readTotal}`;
  if (readingCount) readingCount.textContent = `Читаю зараз: ${readingTotal}`;
  if (plannedCount) plannedCount.textContent = `В планах: ${plannedTotal}`;
}

// Екранування спеціальних HTML-символів для захисту від XSS
function escapeHtml(str) {
  const map = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  };
  return String(str).replace(/[&<>"']/g, (ch) => map[ch]);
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

// Рендер списку карток книг у переданий контейнер
function renderBooks(booksArray, listContainer) {
  if (!listContainer) return;
  listContainer.innerHTML = "";

  if (booksArray.length === 0) {
    listContainer.innerHTML = `<p class="empty-message">Книг у цій категорії поки немає.</p>`;
    updateStatistics();
    return;
  }

  booksArray.forEach((book) => {
    const bookCard = document.createElement("article");
    bookCard.classList.add("card");

    const title = document.createElement("h3");
    const titleLink = document.createElement("a");
    titleLink.href = `#/books/${book.id}`;
    titleLink.dataset.link = "";
    titleLink.classList.add("card-title-link");
    titleLink.textContent = book.title;
    title.append(titleLink);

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

    const detailsLink = document.createElement("a");
    detailsLink.href = `#/books/${book.id}`;
    detailsLink.dataset.link = "";
    detailsLink.classList.add("details-link");
    detailsLink.textContent = "Детальніше →";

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
      detailsLink,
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

// Показ або приховування індикатора завантаження під час пошуку
function showLoading(isLoading, loadingIndicator) {
  if (loadingIndicator) {
    loadingIndicator.style.display = isLoading ? "block" : "none";
  }
}

// Відображення повідомлення про помилку під час пошуку книг
function showError(message, errorContainer, errorText) {
  if (errorText) errorText.textContent = message;
  if (errorContainer) {
    errorContainer.style.display = message ? "flex" : "none";
  }
}

// Завантаження списку книг із локального серверного API (/api/books)
async function loadData(query, elements) {
  const { loadingIndicator, errorContainer, errorText, listContainer } =
    elements;
  showLoading(true, loadingIndicator);
  showError("", errorContainer, errorText);
  listContainer.innerHTML = "";

  try {
    const url = query ? `${API_URL}?q=${encodeURIComponent(query)}` : API_URL;
    const response = await fetch(url);

    if (!response.ok) throw new Error(`Помилка сервера: ${response.status}`);

    const data = await response.json();

    if (!Array.isArray(data) || data.length === 0) {
      throw new Error("За вашим запитом нічого не знайдено.");
    }

    const formattedBooks = data.map((book, idx) => {
      return {
        id: book.id || Date.now() + idx,
        title: book.title,
        author: book.author || "Невідомий автор",
        status: book.status || "в планах",
        rating: Number(book.rating) || 5,
        currentPage: Number(book.currentPage) || 0,
        totalPages: Number(book.totalPages) || 250,
      };
    });

    renderBooks(formattedBooks, listContainer);
  } catch (error) {
    if (error.message === "За вашим запитом нічого не знайдено.") {
      showError(error.message, errorContainer, errorText);
    } else {
      showError(
        "Не вдалося завантажити дані. Спробуйте пізніше.",
        errorContainer,
        errorText,
      );
    }
    console.error("Деталі помилки:", error);
  } finally {
    showLoading(false, loadingIndicator);
  }
}

// --- Обробники подій ---

// Підключення обробників дій для списку книг у поточній view-функції
function attachBooksListHandlers(listContainer, onRefreshCurrentView) {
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

        onRefreshCurrentView();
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

      onRefreshCurrentView();
    }

    if (event.target.classList.contains("add-pages-btn")) {
      const targetBook = books.find((b) => b.id === bookId);
      const card = event.target.closest(".card");
      if (targetBook && card) {
        updateBookProgress(bookId, (targetBook.currentPage || 0) + 10, card);
      }
    }
  });
}

// Відображення головної сторінки зі списком усіх книг, формою додавання та пошуком
function renderHomeView() {
  appContainer.innerHTML = `
    <section id="add-book">
      <h2>Додати книгу</h2>
      <form id="add-book-form">
        <label for="title">Назва книги:</label>
        <input type="text" id="title" name="title" required />

        <label for="author">Автор:</label>
        <input
          type="text"
          id="author"
          name="author"
          pattern="[^0-9]+"
          required
        />

        <label for="status">Статус:</label>
        <select id="status" name="status">
          <option value="прочитано">Прочитано</option>
          <option value="читаю">Читаю</option>
          <option value="в планах">В планах</option>
        </select>

        <label for="rating">Рейтинг (1–5):</label>
        <input
          type="number"
          id="rating"
          name="rating"
          min="1"
          max="5"
          value="5"
          required
        />

        <label for="total-pages">Усього сторінок:</label>
        <input
          type="number"
          id="total-pages"
          name="totalPages"
          min="1"
          value="300"
          required
        />

        <label for="current-page">Прочитано сторінок:</label>
        <input
          type="number"
          id="current-page"
          name="currentPage"
          min="0"
          value="0"
          required
        />

        <button type="submit">Додати книгу</button>
      </form>
    </section>

    <section id="search-section">
      <h2>Пошук книг</h2>
      <div class="search-controls">
        <input
          type="text"
          id="search-input"
          placeholder="Введіть назву книги"
        />
        <button id="search-button" type="button">Знайти</button>
      </div>

      <p id="loading-indicator" class="loading-indicator" style="display: none">
        Пошук книги...
      </p>

      <div id="error-container" class="error-container" style="display: none">
        <p id="error-text" class="error-text"></p>
        <button id="retry-button" class="retry-button" type="button">Оновити</button>
      </div>
    </section>

    <section id="my-books">
      <h2>Мої книги</h2>
      <div id="db-error" class="error-container" style="display: none; margin-bottom: 1rem">
        <p id="db-error-text" class="error-text"></p>
      </div>
      <div class="cards" id="books-list"></div>
    </section>
  `;

  const listContainer = appContainer.querySelector("#books-list");
  const form = appContainer.querySelector("#add-book-form");
  const authorInput = appContainer.querySelector("#author");
  const searchInput = appContainer.querySelector("#search-input");
  const searchButton = appContainer.querySelector("#search-button");
  const retryButton = appContainer.querySelector("#retry-button");
  const loadingIndicator = appContainer.querySelector("#loading-indicator");
  const errorContainer = appContainer.querySelector("#error-container");
  const errorText = appContainer.querySelector("#error-text");
  const dbErrorContainer = appContainer.querySelector("#db-error");
  const dbErrorText = appContainer.querySelector("#db-error-text");

  if (dbErrorMessage) {
    showDBError(dbErrorMessage, dbErrorContainer, dbErrorText);
  }

  renderBooks(books, listContainer);
  attachBooksListHandlers(listContainer, () =>
    renderBooks(books, listContainer),
  );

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

    const titleInput = form.querySelector("#title");
    const statusInput = form.querySelector("#status");
    const ratingInput = form.querySelector("#rating");
    const totalPagesInput = form.querySelector("#total-pages");
    const currentPageInput = form.querySelector("#current-page");

    const totalPages = Math.max(1, Number(totalPagesInput.value) || 100);
    // Якщо статус "прочитано", одразу ставимо 100% сторінок
    const currentPage =
      statusInput.value === "прочитано"
        ? totalPages
        : Math.min(
            totalPages,
            Math.max(0, Number(currentPageInput.value) || 0),
          );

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

    renderBooks(books, listContainer);
    form.reset();
  });

  searchButton.addEventListener("click", () => {
    const query = searchInput.value.trim();
    if (query) {
      loadData(query, {
        loadingIndicator,
        errorContainer,
        errorText,
        listContainer,
      });
    } else {
      showError(
        "Будь ласка, введіть назву книги для пошуку.",
        errorContainer,
        errorText,
      );
    }
  });

  retryButton.addEventListener("click", () => {
    const query = searchInput.value.trim();
    if (query) {
      loadData(query, {
        loadingIndicator,
        errorContainer,
        errorText,
        listContainer,
      });
    }
  });
}

// Відображення сторінки фільтрації книг за статусом (маршрут "/status/:status")
function renderStatusView({ status }) {
  const normalizedStatus = status.toLowerCase();

  if (!VALID_STATUSES.includes(normalizedStatus)) {
    renderNotFoundView();
    return;
  }

  const filteredBooks = books.filter((b) => b.status === normalizedStatus);

  appContainer.innerHTML = `
    <section id="filtered-books">
      <div class="view-header">
        <h2>Книги зі статусом: «${escapeHtml(normalizedStatus)}» (${filteredBooks.length})</h2>
        <a href="#/" data-link class="back-link">← Усі книги</a>
      </div>
      <div class="cards" id="books-list"></div>
    </section>
  `;

  const listContainer = appContainer.querySelector("#books-list");
  renderBooks(filteredBooks, listContainer);
  attachBooksListHandlers(listContainer, () =>
    renderStatusView({ status: normalizedStatus }),
  );
}

// Відображення сторінки деталей конкретної книги (маршрут "/books/:id")
function renderBookDetailView({ id }) {
  const book = books.find((b) => String(b.id) === String(id));

  if (!book) {
    appContainer.innerHTML = `
      <section class="not-found-box">
        <h2>Книгу не знайдено</h2>
        <p>Запис із ідентифікатором <strong>#${escapeHtml(id)}</strong> відсутній у вашій бібліотеці.</p>
        <a href="#/" data-link class="back-link">← Повернутися до списку книг</a>
      </section>
    `;
    updateStatistics();
    return;
  }

  const totalPages = Number(book.totalPages) || 100;
  const currentPage = Number(book.currentPage) || 0;
  const percent = calculateProgressPercent(currentPage, totalPages);

  appContainer.innerHTML = `
    <section class="book-detail-section">
      <a href="#/" data-link class="back-link">← Назад до списку книг</a>

      <article class="card book-detail-card" id="detail-card">
        <h2>${escapeHtml(book.title)}</h2>
        <p><strong>Автор:</strong> ${escapeHtml(book.author)}</p>
        <p><strong>Рейтинг:</strong> ${"★".repeat(book.rating)} (${book.rating}/5)</p>
        <p>
          <strong>Статус:</strong>
          <span class="status"></span>
          <select class="status-select" data-id="${book.id}">
            <option value="прочитано" ${book.status === "прочитано" ? "selected" : ""}>Прочитано</option>
            <option value="читаю" ${book.status === "читаю" ? "selected" : ""}>Читаю</option>
            <option value="в планах" ${book.status === "в планах" ? "selected" : ""}>В планах</option>
          </select>
        </p>

        <div class="reading-progress">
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
        </div>

        <button type="button" class="delete-btn" data-id="${book.id}">Видалити книгу</button>
      </article>
    </section>
  `;

  const cardEl = appContainer.querySelector("#detail-card");
  const badgeEl = cardEl.querySelector(".status");
  const fillEl = cardEl.querySelector(".progress-fill");
  const statusSelect = cardEl.querySelector(".status-select");
  const progressInput = cardEl.querySelector(".progress-input");
  const addPagesBtn = cardEl.querySelector(".add-pages-btn");
  const deleteBtn = cardEl.querySelector(".delete-btn");

  applyCardStatusStyles(cardEl, badgeEl, book.status);
  requestAnimationFrame(() => {
    fillEl.style.width = `${percent}%`;
  });

  // Оновлення статусу книги на сторінці деталей
  statusSelect.addEventListener("change", async (event) => {
    book.status = event.target.value;

    // Синхронізуємо сторінки при ручній зміні статусу
    if (book.status === "прочитано") {
      book.currentPage = book.totalPages || 100;
    } else if (book.status === "в планах") {
      book.currentPage = 0;
    } else if (book.status === "читаю" && book.currentPage >= book.totalPages) {
      book.currentPage = Math.max(0, (book.totalPages || 100) - 1);
    }

    saveToLocalStorage(books);
    try {
      await saveBookToDB(book);
    } catch (error) {
      console.error("Помилка оновлення статусу в IndexedDB:", error);
    }
    renderBookDetailView({ id: book.id });
  });

  progressInput.addEventListener("change", (event) => {
    updateBookProgress(book.id, event.target.value, cardEl);
  });

  addPagesBtn.addEventListener("click", () => {
    updateBookProgress(book.id, (book.currentPage || 0) + 10, cardEl);
  });

  deleteBtn.addEventListener("click", async () => {
    books = books.filter((b) => b.id !== book.id);
    saveToLocalStorage(books);
    try {
      await deleteBookFromDB(book.id);
    } catch (error) {
      console.error("Помилка видалення книги з IndexedDB:", error);
    }
    navigate("#/");
  });

  updateStatistics();
}

// Відображення сторінки помилки 404 для неіснуючих маршрутів
function renderNotFoundView() {
  appContainer.innerHTML = `
    <section class="not-found-box">
      <h2>404 — Сторінку не знайдено</h2>
      <p>Запитаний маршрут не існує в застосунку.</p>
      <a href="#/" data-link class="back-link">Повернутися на головну</a>
    </section>
  `;
  updateStatistics();
}

// Таблиця маршрутів домену "Трекер прочитаних книг"
const routes = [
  { path: "/", view: renderHomeView },
  { path: "/books/:id", view: renderBookDetailView },
  { path: "/status/:status", view: renderStatusView },
];

// Зіставлення поточного шляху з шаблонами маршрутів та витягування параметрів
function matchRoute(path) {
  const normalizedPath = path !== "/" ? path.replace(/\/+$/, "") : "/";

  for (const route of routes) {
    const paramNames = [];
    const pattern = route.path.replace(/:([^/]+)/g, (_, paramName) => {
      paramNames.push(paramName);
      return "([^/]+)";
    });

    const regex = new RegExp(`^${pattern}$`);
    const match = normalizedPath.match(regex);

    if (match) {
      const params = {};
      paramNames.forEach((name, index) => {
        params[name] = decodeURIComponent(match[index + 1]);
      });
      return { route, params };
    }
  }

  return null;
}

// Отримання поточного шляху маршруту з хешу адресного рядка
function getCurrentPath() {
  const hash = window.location.hash;
  if (!hash || hash === "#") return "/";
  return hash.startsWith("#") ? hash.slice(1) : hash;
}

// Підсвічування активного пункту меню відповідно до поточного маршруту
function updateActiveNavLink(currentPath) {
  const navLinks = document.querySelectorAll("nav a[data-link]");
  navLinks.forEach((link) => {
    const linkPath = link.getAttribute("href").replace(/^#/, "");
    link.classList.toggle(
      "active",
      decodeURIComponent(linkPath) === currentPath,
    );
  });
}

// Головна функція роутера для вибору та запуску відповідної view-функції
function router() {
  const currentPath = getCurrentPath();
  updateActiveNavLink(currentPath);

  const matched = matchRoute(currentPath);
  if (matched) {
    matched.route.view(matched.params);
  } else {
    renderNotFoundView();
  }
}

// Програмний перехід за внутрішнім маршрутом без перезавантаження сторінки
function navigate(href) {
  const targetHash = href.startsWith("#") ? href : `#${href}`;
  if (window.location.hash === targetHash) {
    router();
  } else {
    window.location.hash = targetHash;
  }
}

// Перехоплення кліків за внутрішніми посиланнями з атрибутом data-link
document.addEventListener("click", (event) => {
  const link = event.target.closest("[data-link]");
  if (!link) return;

  event.preventDefault();
  const href = link.getAttribute("href");
  if (href) {
    navigate(href);
  }
});

// Обробка навігації браузера (кнопки «Назад» та «Вперед»)
window.addEventListener("hashchange", router);

// Ініціалізація даних застосунку з IndexedDB / localStorage та перший запуск роутера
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
  } catch (error) {
    console.error("Помилка доступу до IndexedDB:", error);
    dbErrorMessage =
      "Не вдалося відкрити локальну базу даних IndexedDB. Використовується резервне сховище.";

    const localBooks = loadFromLocalStorage();
    books = localBooks.length > 0 ? localBooks : defaultBooks;
  }

  router();
}

// Запуск застосунку
initApp();
