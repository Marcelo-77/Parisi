const API_BASE_URL = '/api/funcionarios';

let funcionarios = [];
let funcionariosFiltrados = [];
let hasSearched = false;
let funcionarioSelecionado = null;

const elements = {
    searchNome: document.getElementById('searchNome'),
    searchEmail: document.getElementById('searchEmail'),
    searchStatus: document.getElementById('searchStatus'),
    searchDataInicio: document.getElementById('searchDataInicio'),
    searchDataFim: document.getElementById('searchDataFim'),
    limparFiltros: document.getElementById('limparFiltros'),
    pesquisar: document.getElementById('pesquisar'),
    ordenarPor: document.getElementById('ordenarPor'),
    direcao: document.getElementById('direcao'),
    resultsCount: document.getElementById('resultsCount'),
    resultsTime: document.getElementById('resultsTime'),
    resultsSummary: document.getElementById('resultsSummary'),
    loadingIndicator: document.getElementById('loadingIndicator'),
    employeesTableBody: document.getElementById('employeesTableBody'),
    deleteModal: document.getElementById('deleteModal'),
    deleteFuncionarioInfo: document.getElementById('deleteFuncionarioInfo'),
    confirmDelete: document.getElementById('confirmDelete')
};

const TABLE_COLSPAN = 6;

function escapeHtml(text) {
    if (text == null || text === '') return '';
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function renderUserAvatar(user) {
    if (window.BrandImage) {
        return window.BrandImage.renderUserImageMarkup(user.photo, user.nome, 'brand-image--table');
    }
    return escapeHtml(user.nome || '—');
}

function toDateOnly(value) {
    if (!value) return '';
    if (value instanceof Date && !Number.isNaN(value.getTime())) {
        const pad = (n) => String(n).padStart(2, '0');
        return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
    }
    const text = String(value).trim();
    const match = text.match(/^(\d{4}-\d{2}-\d{2})/);
    return match ? match[1] : '';
}

document.addEventListener('DOMContentLoaded', function () {
    setupEventListeners();
    loadFuncionarios();
});

function setupEventListeners() {
    if (elements.limparFiltros) elements.limparFiltros.addEventListener('click', limparFiltros);
    if (elements.pesquisar) elements.pesquisar.addEventListener('click', aplicarFiltros);
    if (elements.confirmDelete) elements.confirmDelete.addEventListener('click', confirmarExclusao);
    if (elements.employeesTableBody) elements.employeesTableBody.addEventListener('click', handleResultsClick);

    const filterInputs = [
        elements.searchNome,
        elements.searchEmail,
        elements.searchStatus,
        elements.searchDataInicio,
        elements.searchDataFim,
        elements.ordenarPor,
        elements.direcao
    ];

    filterInputs.forEach((input) => {
        if (!input) return;
        input.addEventListener('keydown', (event) => {
            if (event.key === 'Enter') {
                event.preventDefault();
                aplicarFiltros();
            }
        });
    });

    document.addEventListener('click', (event) => {
        if (event.target.classList.contains('modal')) {
            closeModal(event.target.id);
        }
    });

    const closeDeleteModalEl = document.getElementById('closeDeleteModal');
    const cancelDeleteModalEl = document.getElementById('cancelDeleteModal');
    if (closeDeleteModalEl) closeDeleteModalEl.addEventListener('click', () => closeModal('deleteModal'));
    if (cancelDeleteModalEl) cancelDeleteModalEl.addEventListener('click', () => closeModal('deleteModal'));
}

function handleResultsClick(event) {
    const actionButton = event.target.closest('.btn-action');
    if (!actionButton) return;

    const row = event.target.closest('tr');
    if (!row || !row.dataset.id) return;

    const id = row.dataset.id;
    if (actionButton.classList.contains('btn-view')) {
        verDetalhes(id);
    } else if (actionButton.classList.contains('btn-edit')) {
        editarFuncionario(id);
    } else if (actionButton.classList.contains('btn-delete')) {
        excluirFuncionario(id);
    }
}

async function loadFuncionarios() {
    try {
        showLoading(true);
        const response = await fetch(API_BASE_URL);
        const data = await response.json();

        if (data.success) {
            funcionarios = data.data || [];
            funcionariosFiltrados = [];
            hasSearched = false;
            renderInitialState();
        } else {
            throw new Error(data.error || 'Error loading users');
        }
    } catch (error) {
        console.error('Error loading users:', error);
        showError('Error loading users: ' + error.message);
        renderErrorState();
    } finally {
        showLoading(false);
    }
}

function limparFiltros() {
    if (elements.searchNome) elements.searchNome.value = '';
    if (elements.searchEmail) elements.searchEmail.value = '';
    if (elements.searchStatus) elements.searchStatus.value = '';
    if (elements.searchDataInicio) elements.searchDataInicio.value = '';
    if (elements.searchDataFim) elements.searchDataFim.value = '';
    if (elements.ordenarPor) elements.ordenarPor.value = 'nome';
    if (elements.direcao) elements.direcao.value = 'asc';
    if (elements.resultsTime) elements.resultsTime.textContent = '';
    hasSearched = false;
    funcionariosFiltrados = [];
    renderInitialState();
}

function renderEmptyState(message) {
    if (!elements.employeesTableBody) return;
    elements.employeesTableBody.innerHTML = `
        <tr class="empty-state-row">
            <td colspan="${TABLE_COLSPAN}" class="empty-state">
                <i class="fas fa-search"></i>
                <p>${message}</p>
            </td>
        </tr>
    `;
}

function renderInitialState() {
    renderEmptyState('Use the filters above and click <strong>Search</strong> to load users.');
    updateResultsInfo();
    updateResultsSummary();
}

function renderErrorState() {
    renderEmptyState('Unable to load users. Please refresh the page and try again.');
    updateResultsInfo();
    updateResultsSummary();
}

function aplicarFiltros() {
    hasSearched = true;
    const startTime = performance.now();

    const filtros = {
        nome: elements.searchNome ? elements.searchNome.value.toLowerCase().trim() : '',
        email: elements.searchEmail ? elements.searchEmail.value.toLowerCase().trim() : '',
        status: elements.searchStatus ? elements.searchStatus.value : '',
        dataInicio: elements.searchDataInicio ? elements.searchDataInicio.value : '',
        dataFim: elements.searchDataFim ? elements.searchDataFim.value : ''
    };

    funcionariosFiltrados = funcionarios.filter((funcionario) => {
        if (filtros.nome) {
            const matchesName = funcionario.nome && String(funcionario.nome).toLowerCase().includes(filtros.nome);
            const matchesEmail = funcionario.email && String(funcionario.email).toLowerCase().includes(filtros.nome);
            if (!matchesName && !matchesEmail) {
                return false;
            }
        }

        if (filtros.email && (!funcionario.email || !String(funcionario.email).toLowerCase().includes(filtros.email))) {
            return false;
        }

        if (filtros.status && String(funcionario.ativo) !== filtros.status) {
            return false;
        }

        const registrationDate = toDateOnly(funcionario.dataAdmissao);
        if (filtros.dataInicio && (!registrationDate || registrationDate < filtros.dataInicio)) {
            return false;
        }

        if (filtros.dataFim && (!registrationDate || registrationDate > filtros.dataFim)) {
            return false;
        }

        return true;
    });

    aplicarOrdenacao();

    const searchTime = Math.round(performance.now() - startTime);
    if (elements.resultsTime) {
        elements.resultsTime.textContent = `Search completed in ${searchTime}ms`;
    }
}

function aplicarOrdenacao() {
    const campo = elements.ordenarPor && elements.ordenarPor.value ? elements.ordenarPor.value : 'nome';
    const direcao = elements.direcao && elements.direcao.value ? elements.direcao.value : 'asc';

    funcionariosFiltrados.sort((a, b) => {
        let valorA = a[campo];
        let valorB = b[campo];

        if (valorA == null) valorA = '';
        if (valorB == null) valorB = '';

        if (typeof valorA === 'string') valorA = valorA.toLowerCase();
        if (typeof valorB === 'string') valorB = valorB.toLowerCase();

        if (campo === 'dataAdmissao' || campo === 'criadoEm') {
            valorA = new Date(valorA);
            valorB = new Date(valorB);
        }

        if (direcao === 'asc') {
            return valorA > valorB ? 1 : -1;
        }
        return valorA < valorB ? 1 : -1;
    });

    renderResults();
}

function renderResults() {
    if (!elements.employeesTableBody) return;

    if (!hasSearched) {
        renderInitialState();
        return;
    }

    if (!funcionariosFiltrados.length) {
        renderEmptyState('No users found. Adjust the filters or <a href="users.html">register a new user</a>.');
    } else {
        elements.employeesTableBody.innerHTML = funcionariosFiltrados
            .map((funcionario) => createFuncionarioRowHTML(funcionario))
            .join('');
    }

    updateResultsInfo();
    updateResultsSummary();
}

function createFuncionarioRowHTML(funcionario) {
    const statusClass = funcionario.ativo ? 'ativo' : 'inativo';
    const statusText = funcionario.ativo ? 'Active' : 'Inactive';
    const registrationDate = funcionario.dataAdmissao ? formatDate(funcionario.dataAdmissao) : '—';
    const id = escapeHtml(funcionario.id || '');

    return `
        <tr class="mobile-result-row" data-id="${id}">
            <td data-label="User">
                <div class="search-users-name-cell">
                    ${renderUserAvatar(funcionario)}
                    <strong>${escapeHtml(funcionario.nome || '—')}</strong>
                </div>
            </td>
            <td data-label="Email">${escapeHtml(funcionario.email || '—')}</td>
            <td data-label="Phone">${escapeHtml(funcionario.telefone || '—')}</td>
            <td data-label="Registration Date">${registrationDate}</td>
            <td data-label="Status"><span class="status-badge ${statusClass}"><i class="fas fa-circle"></i> ${statusText}</span></td>
            <td class="td-actions" data-label="Actions">
                <div class="search-users-actions action-buttons">
                    <button type="button" class="btn-action view btn-view" title="View">
                        <i class="fas fa-eye"></i> <span>View</span>
                    </button>
                    <button type="button" class="btn-action edit btn-edit" title="Edit">
                        <i class="fas fa-edit"></i> <span>Edit</span>
                    </button>
                    <button type="button" class="btn-action delete btn-delete" title="Delete">
                        <i class="fas fa-trash"></i> <span>Del.</span>
                    </button>
                </div>
            </td>
        </tr>
    `;
}

function updateResultsInfo() {
    const total = hasSearched ? funcionariosFiltrados.length : 0;
    if (elements.resultsCount) {
        elements.resultsCount.textContent = `${total} user${total !== 1 ? 's' : ''}`;
    }
}

function updateResultsSummary() {
    if (!elements.resultsSummary) return;

    if (!hasSearched) {
        elements.resultsSummary.hidden = true;
        elements.resultsSummary.innerHTML = '';
        return;
    }

    const activeCount = funcionariosFiltrados.filter((user) => user.ativo !== false).length;
    const inactiveCount = funcionariosFiltrados.length - activeCount;

    elements.resultsSummary.innerHTML = `
        <span class="search-users-chip"><i class="fas fa-users"></i> ${funcionariosFiltrados.length} matched</span>
        <span class="search-users-chip is-active"><i class="fas fa-circle"></i> ${activeCount} active</span>
        <span class="search-users-chip is-inactive"><i class="fas fa-circle"></i> ${inactiveCount} inactive</span>
    `;
    elements.resultsSummary.hidden = false;
}

function verDetalhes(id) {
    if (!id) return;
    window.location.href = `users.html?view=${encodeURIComponent(id)}`;
}

function editarFuncionario(id) {
    if (!id) return;
    window.location.href = `users.html?edit=${encodeURIComponent(id)}`;
}

function excluirFuncionario(id) {
    const funcionario = funcionarios.find((item) => item.id === id);
    if (!funcionario || !elements.deleteFuncionarioInfo) return;

    funcionarioSelecionado = funcionario;
    elements.deleteFuncionarioInfo.innerHTML = `
        <div class="search-users-delete-card">
            ${renderUserAvatar(funcionario)}
            <div>
                <strong>${escapeHtml(funcionario.nome || '')}</strong>
                <small>${escapeHtml(funcionario.email || '')}</small>
            </div>
        </div>
    `;

    openModal('deleteModal');
}

async function confirmarExclusao() {
    if (!funcionarioSelecionado) return;

    try {
        const response = await fetch(`${API_BASE_URL}/${funcionarioSelecionado.id}/permanente`, {
            method: 'DELETE'
        });
        const data = await response.json();

        if (response.ok && data.success) {
            funcionarios = funcionarios.filter((item) => item.id !== funcionarioSelecionado.id);
            if (hasSearched) {
                aplicarFiltros();
            } else {
                renderInitialState();
            }
            closeModal('deleteModal');
            showSuccess('User deleted successfully.');
        } else {
            throw new Error(data.error || 'Error deleting user');
        }
    } catch (error) {
        console.error('Error deleting user:', error);
        showError('Error deleting user: ' + error.message);
    }
}

function openModal(modalId) {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    modal.style.display = 'block';
    document.body.style.overflow = 'hidden';
}

function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    modal.style.display = 'none';
    document.body.style.overflow = 'auto';
    funcionarioSelecionado = null;
}

function showLoading(show) {
    if (elements.loadingIndicator) {
        elements.loadingIndicator.style.display = show ? 'flex' : 'none';
    }
}

function showSuccess(message) {
    console.log('OK', message);
}

function showError(message) {
    console.error(message);
    alert('Error: ' + message);
}

function formatDate(dateString) {
    const dateOnly = toDateOnly(dateString);
    if (!dateOnly) return '—';
    const [year, month, day] = dateOnly.split('-').map(Number);
    return new Date(year, month - 1, day).toLocaleDateString('en-AU');
}
