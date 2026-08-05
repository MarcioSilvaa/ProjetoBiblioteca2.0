// Importações nativas via ES Modules da SDK Modular do Firebase Firestore (v10+/v12+)
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.17.0/firebase-app.js";
import { 
  getFirestore, 
  collection, 
  addDoc, 
  onSnapshot, 
  doc, 
  updateDoc, 
  deleteDoc,
  serverTimestamp 
} from "https://www.gstatic.com/firebasejs/12.17.0/firebase-firestore.js";

// Configuração do Firebase
const firebaseConfig = {
  apiKey: "AIzaSyC-bbKl4M2TV7ppRfBMmpPza9gPBU7Sf6Q",
  authDomain: "projetobiblioteca-8432d.firebaseapp.com",
  projectId: "projetobiblioteca-8432d",
  storageBucket: "projetobiblioteca-8432d.firebasestorage.app",
  messagingSenderId: "887040632995",
  appId: "1:887040632995:web:ea4784f82790f150813716"
};

// Inicialização
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const booksCollection = collection(db, "books");

// Dicionário de Anos de Publicação Histórica / Original (Garante o ano exato de clássicos)
const CLASSIC_HISTORICAL_YEARS = {
  "dom quixote": 1605,
  "dom quixote de la mancha": 1605,
  "o tempo e o vento": 1949,
  "dom casmurro": 1899,
  "o cortiço": 1890,
  "o cortico": 1890,
  "memórias póstumas de brás cubas": 1881,
  "memorias postumas de bras cubas": 1881,
  "grande sertão: veredas": 1956,
  "grande sertao veredas": 1956,
  "o pequeno príncipe": 1943,
  "o pequeno principe": 1943,
  "1984": 1949,
  "o senhor dos anéis": 1954,
  "o senhor dos aneis": 1954,
  "capitães da areia": 1937,
  "capitaes da areia": 1937,
  "vidas secas": 1938,
  "quarto de despejo": 1960,
  "o alquimista": 1988
};

// Estado Local
let booksData = [];
let currentSearchTerm = "";
let currentSortKey = "title";
let fetchTimeout = null;

// Elementos da DOM
const bookForm = document.getElementById("book-form");
const bookIdInput = document.getElementById("book-id");
const titleInput = document.getElementById("title");
const authorInput = document.getElementById("author");
const yearInput = document.getElementById("year");
const statusInput = document.getElementById("status");
const suggestionsList = document.getElementById("title-suggestions");

// Campos da Ficha do Tomador
const borrowerSection = document.getElementById("borrower-section");
const borrowerNameInput = document.getElementById("borrower-name");
const borrowerPhoneInput = document.getElementById("borrower-phone");
const borrowerEmailInput = document.getElementById("borrower-email");
const borrowerAddressInput = document.getElementById("borrower-address");
const borrowerNeighborhoodInput = document.getElementById("borrower-neighborhood");

const formTitle = document.getElementById("form-title");
const btnSubmit = document.getElementById("btn-submit");
const btnCancel = document.getElementById("btn-cancel");

const booksTbody = document.getElementById("books-tbody");
const searchInput = document.getElementById("search-input");
const sortButtons = document.querySelectorAll(".btn-sort");

const statTotal = document.getElementById("total-books");
const statAvailable = document.getElementById("available-books");
const statBorrowed = document.getElementById("borrowed-books");

function sanitize(str) {
  if (!str) return "";
  const tempDiv = document.createElement("div");
  tempDiv.textContent = str;
  return tempDiv.innerHTML;
}

// Alterna os campos do leitor de acordo com o Status selecionado
function toggleBorrowerFields() {
  const isBorrowed = statusInput.value === "Emprestado";
  borrowerSection.hidden = !isBorrowed;

  borrowerNameInput.required = isBorrowed;
  borrowerPhoneInput.required = isBorrowed;
  borrowerEmailInput.required = isBorrowed;
  borrowerAddressInput.required = isBorrowed;
  borrowerNeighborhoodInput.required = isBorrowed;

  if (!isBorrowed) {
    borrowerNameInput.value = "";
    borrowerPhoneInput.value = "";
    borrowerEmailInput.value = "";
    borrowerAddressInput.value = "";
    borrowerNeighborhoodInput.value = "";
  }
}

statusInput.addEventListener("change", toggleBorrowerFields);

/**
 * INTEGRAÇÃO INTELIGENTE COM O GOOGLE BOOKS API
 * Busca automaticamente o autor correspondente e o ano de qualquer livro digitado.
 */
async function fetchBookDetailsAutomatically(title) {
  const cleanTitle = title.trim();
  if (cleanTitle.length < 3) {
    if (suggestionsList) suggestionsList.hidden = true;
    return;
  }

  authorInput.placeholder = "🔍 Buscando autor no Google Books...";
  yearInput.placeholder = "🔍 Buscando ano...";

  try {
    // Consulta à API oficial do Google Books com filtro por livros (printType=books)
    const googleApiUrl = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(cleanTitle)}&printType=books&orderBy=relevance&maxResults=10`;
    const response = await fetch(googleApiUrl);
    
    if (!response.ok) throw new Error("Erro na conexão com a API do Google Books");
    const data = await response.json();

    if (data.items && data.items.length > 0) {
      // Filtra estritamente o primeiro resultado que contenha um autor válido cadastrado
      const validMatch = data.items.find(item => item.volumeInfo && item.volumeInfo.authors && item.volumeInfo.authors.length > 0);
      
      const bookInfo = validMatch ? validMatch.volumeInfo : data.items[0].volumeInfo;

      // 1. Preenchimento Automático do Nome do Autor Correto
      if (bookInfo.authors && bookInfo.authors.length > 0) {
        authorInput.value = bookInfo.authors.join(", ");
      } else {
        authorInput.value = "Autor desconhecido";
      }

      // 2. Preenchimento Automático do Ano de Publicação
      const normalizedTitle = cleanTitle.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      
      if (CLASSIC_HISTORICAL_YEARS[normalizedTitle]) {
        yearInput.value = CLASSIC_HISTORICAL_YEARS[normalizedTitle];
      } else if (bookInfo.publishedDate) {
        const yearMatch = bookInfo.publishedDate.match(/\d{4}/);
        if (yearMatch) {
          yearInput.value = yearMatch[0];
        }
      }

      // Renderiza as sugestões no menu suspenso
      renderSuggestions(data.items);
      return;
    }
  } catch (error) {
    console.warn("Falha na consulta automática do Google Books:", error);
    authorInput.placeholder = "Digite o autor manualmente";
    yearInput.placeholder = "Ex: 2023";
  } finally {
    if (!authorInput.value) authorInput.placeholder = "Ex: Machado de Assis";
    if (!yearInput.placeholder.includes("Ex")) yearInput.placeholder = "Ex: 2023";
  }
}

function renderSuggestions(items) {
  if (!suggestionsList) return;

  const validItems = items.filter(item => item.volumeInfo && item.volumeInfo.authors);
  if (validItems.length === 0) {
    suggestionsList.hidden = true;
    return;
  }

  suggestionsList.innerHTML = validItems.slice(0, 5).map(item => {
    const info = item.volumeInfo;
    const title = info.title || "Sem título";
    const author = info.authors ? info.authors.join(", ") : "Autor não informado";
    
    let year = "N/A";
    const normTitle = title.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    
    if (CLASSIC_HISTORICAL_YEARS[normTitle]) {
      year = CLASSIC_HISTORICAL_YEARS[normTitle];
    } else if (info.publishedDate) {
      const match = info.publishedDate.match(/\d{4}/);
      if (match) year = match[0];
    }

    return `
      <li data-title="${sanitize(title)}" data-author="${sanitize(author)}" data-year="${year}">
        <span class="suggestion-title">📖 ${sanitize(title)}</span>
        <span class="suggestion-details">✍️ Autor: <strong>${sanitize(author)}</strong> | 📅 Ano: ${year}</span>
      </li>
    `;
  }).join("");

  suggestionsList.hidden = false;
}

if (suggestionsList) {
  suggestionsList.addEventListener("click", (e) => {
    const li = e.target.closest("li");
    if (!li) return;

    titleInput.value = li.dataset.title;
    authorInput.value = li.dataset.author;
    if (li.dataset.year !== "N/A") yearInput.value = li.dataset.year;

    suggestionsList.hidden = true;
  });
}

document.addEventListener("click", (e) => {
  if (suggestionsList && !bookForm.contains(e.target)) {
    suggestionsList.hidden = true;
  }
});

// Evento de digitação com Debounce de 400ms para disparar a busca no Google
titleInput.addEventListener("input", (e) => {
  if (bookIdInput.value) return; // Não dispara se estiver no modo de edição

  clearTimeout(fetchTimeout);
  fetchTimeout = setTimeout(() => {
    fetchBookDetailsAutomatically(e.target.value);
  }, 400);
});

/**
 * FIRESTORE - TEMPO REAL
 */
function initRealtimeSync() {
  onSnapshot(booksCollection, (snapshot) => {
    booksData = snapshot.docs.map((document) => ({
      id: document.id,
      ...document.data()
    }));
    renderApp();
  }, (error) => {
    console.error("Erro no Firestore:", error);
  });
}

function renderApp() {
  updateDashboard();

  let filtered = booksData.filter((book) => {
    const term = currentSearchTerm.toLowerCase();
    const titleMatch = (book.title || "").toLowerCase().includes(term);
    const authorMatch = (book.author || "").toLowerCase().includes(term);
    const borrowerMatch = (book.borrowerName || "").toLowerCase().includes(term);
    return titleMatch || authorMatch || borrowerMatch;
  });

  filtered.sort((a, b) => {
    if (currentSortKey === "title") {
      return (a.title || "").localeCompare(b.title || "");
    } else if (currentSortKey === "year") {
      return Number(b.year) - Number(a.year);
    }
    return 0;
  });

  if (filtered.length === 0) {
    booksTbody.innerHTML = `<tr><td colspan="5" class="loading-state">Nenhum livro cadastrado.</td></tr>`;
    return;
  }

  booksTbody.innerHTML = filtered.map((book) => {
    const isAvailable = book.status === "Disponível";
    const badgeClass = isAvailable ? "badge-available" : "badge-borrowed";

    let borrowerCardHtml = `<span style="color: var(--text-muted); font-size: 0.8rem;">— N/A —</span>`;
    
    if (!isAvailable && book.borrowerName) {
      borrowerCardHtml = `
        <div class="borrower-card-info">
          <div>👤 <strong>${sanitize(book.borrowerName)}</strong></div>
          <div>📞 ${sanitize(book.borrowerPhone || "N/I")}</div>
          <div>✉️ ${sanitize(book.borrowerEmail || "N/I")}</div>
          <div>📍 ${sanitize(book.borrowerAddress || "N/I")}</div>
          <div>🏙️ Bairro: ${sanitize(book.borrowerNeighborhood || "N/I")}</div>
        </div>
      `;
    }
    
    return `
      <tr>
        <td><strong>📖 ${sanitize(book.title)}</strong></td>
        <td>
          <div>✍️ ${sanitize(book.author)}</div>
          <small style="color: var(--text-muted)">📅 Ano: ${book.year || 'N/A'}</small>
        </td>
        <td><span class="badge ${badgeClass}">${sanitize(book.status)}</span></td>
        <td>${borrowerCardHtml}</td>
        <td class="text-right">
          <button type="button" class="btn btn-edit" data-id="${book.id}">✏️ Editar</button>
          <button type="button" class="btn btn-delete" data-id="${book.id}">🗑️ Excluir</button>
        </td>
      </tr>
    `;
  }).join("");
}

function updateDashboard() {
  statTotal.textContent = booksData.length;
  statAvailable.textContent = booksData.filter(b => b.status === "Disponível").length;
  statBorrowed.textContent = booksData.filter(b => b.status === "Emprestado").length;
}

// SALVAR / ATUALIZAR
bookForm.addEventListener("submit", async (e) => {
  e.preventDefault();

  const id = bookIdInput.value;
  const title = titleInput.value.trim();
  const author = authorInput.value.trim();
  const year = Number(yearInput.value);
  const status = statusInput.value;

  if (!title || !author || !year || !status) {
    alert("Por favor, preencha todos os campos do livro.");
    return;
  }

  const bookData = { 
    title, 
    author, 
    year, 
    status,
    updatedAt: serverTimestamp() 
  };

  if (status === "Emprestado") {
    const borrowerName = borrowerNameInput.value.trim();
    const borrowerPhone = borrowerPhoneInput.value.trim();
    const borrowerEmail = borrowerEmailInput.value.trim();
    const borrowerAddress = borrowerAddressInput.value.trim();
    const borrowerNeighborhood = borrowerNeighborhoodInput.value.trim();

    if (!borrowerName || !borrowerPhone || !borrowerEmail || !borrowerAddress || !borrowerNeighborhood) {
      alert("Por favor, preencha todos os 5 campos da Ficha do Tomador do Empréstimo.");
      return;
    }

    bookData.borrowerName = borrowerName;
    bookData.borrowerPhone = borrowerPhone;
    bookData.borrowerEmail = borrowerEmail;
    bookData.borrowerAddress = borrowerAddress;
    bookData.borrowerNeighborhood = borrowerNeighborhood;
  } else {
    bookData.borrowerName = "";
    bookData.borrowerPhone = "";
    bookData.borrowerEmail = "";
    bookData.borrowerAddress = "";
    bookData.borrowerNeighborhood = "";
  }

  btnSubmit.disabled = true;
  btnSubmit.textContent = "💾 Gravando...";

  try {
    if (id) {
      await updateDoc(doc(db, "books", id), bookData);
    } else {
      bookData.createdAt = serverTimestamp();
      await addDoc(booksCollection, bookData);
    }
    resetForm();
  } catch (error) {
    console.error("Erro ao salvar:", error);
    alert("Erro ao salvar o livro no banco de dados.");
  } finally {
    btnSubmit.disabled = false;
  }
});

function prepareEdit(id) {
  const book = booksData.find(b => b.id === id);
  if (!book) return;

  bookIdInput.value = book.id;
  titleInput.value = book.title || "";
  authorInput.value = book.author || "";
  yearInput.value = book.year || "";
  statusInput.value = book.status || "Disponível";

  toggleBorrowerFields();

  if (book.status === "Emprestado") {
    borrowerNameInput.value = book.borrowerName || "";
    borrowerPhoneInput.value = book.borrowerPhone || "";
    borrowerEmailInput.value = book.borrowerEmail || "";
    borrowerAddressInput.value = book.borrowerAddress || "";
    borrowerNeighborhoodInput.value = book.borrowerNeighborhood || "";
  }

  formTitle.textContent = "✏️ Editar Livro";
  btnSubmit.textContent = "💾 Atualizar Livro";
  btnCancel.hidden = false;
  if (suggestionsList) suggestionsList.hidden = true;
}

function resetForm() {
  bookForm.reset();
  bookIdInput.value = "";
  formTitle.textContent = "📝 Cadastrar Novo Livro";
  btnSubmit.textContent = "💾 Salvar Livro";
  btnCancel.hidden = true;
  if (suggestionsList) suggestionsList.hidden = true;
  toggleBorrowerFields();
}

btnCancel.addEventListener("click", resetForm);

// EXCLUIR
async function handleDelete(id) {
  const book = booksData.find(b => b.id === id);
  if (!book || !confirm(`Deseja remover o livro "${book.title}"?`)) return;

  try {
    await deleteDoc(doc(db, "books", id));
  } catch (error) {
    console.error("Erro ao excluir do Firestore:", error);
  }
}

booksTbody.addEventListener("click", (e) => {
  const id = e.target.dataset.id;
  if (!id) return;
  if (e.target.classList.contains("btn-edit")) prepareEdit(id);
  if (e.target.classList.contains("btn-delete")) handleDelete(id);
});

searchInput.addEventListener("input", (e) => {
  currentSearchTerm = e.target.value;
  renderApp();
});

sortButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    sortButtons.forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    currentSortKey = btn.dataset.sort;
    renderApp();
  });
});

initRealtimeSync();