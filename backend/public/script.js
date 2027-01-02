// Configuração da API
const API_BASE_URL = '/api/funcionarios';

let editingUserId = null;
let viewingUserId = null;
let existingPhoto = null;

// Elementos do DOM
const form = document.getElementById('funcionarioForm');
const limparBtn = document.getElementById('limparBtn');
const salvarBtn = document.getElementById('salvarBtn');
const successModal = document.getElementById('successModal');
const errorModal = document.getElementById('errorModal');
const fecharModal = document.getElementById('fecharModal');
const fecharErrorModal = document.getElementById('fecharErrorModal');
const errorMessage = document.getElementById('errorMessage');
const funcionarioInfo = document.getElementById('funcionarioInfo');

// Validações em tempo real
const validacoes = {
    nome: {
        required: true,
        minLength: 2,
        maxLength: 100,
        pattern: /^[a-zA-ZÀ-ÿ\s]+$/,
        message: 'Nome deve conter apenas letras e espaços, entre 2 e 100 caracteres'
    },
    email: {
        required: true,
        pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
        message: 'Email deve ter um formato válido'
    },
    password: {
        required: true,
        minLength: 6,
        maxLength: 100,
        message: 'Senha deve ter entre 6 e 100 caracteres'
    },
    telefone: {
        required: true,
        minLength: 10,
        maxLength: 20,
        pattern: /^[\d\s\(\)\-\+]+$/,
        message: 'Telefone deve conter apenas números, espaços, parênteses, hífens e +'
    },
    cargo: {
        required: true,
        minLength: 2,
        maxLength: 50,
        message: 'Cargo deve ter entre 2 e 50 caracteres'
    },
    departamento: {
        required: true,
        message: 'Selecione um departamento'
    },
    companyId: {
        required: true,
        message: 'Select a company'
    },
    dataAdmissao: {
        required: false,
        message: 'Data de admissão deve ser válida'
    }
};

// Inicialização
document.addEventListener('DOMContentLoaded', async function() {
    setupEventListeners();
    setupFormValidation();
    initSectorSelect();
    await loadCompanies();
    await initializePageMode();
    checkAPIHealth();
});

function initSectorSelect() {
    const select = document.getElementById('sector');
    if (!select || !window.SectionOptions) return;
    window.SectionOptions.populateSectionSelect(select, {
        includeEmpty: true,
        emptyLabel: 'No sector',
        emptyValue: ''
    });
}

async function loadCompanies() {
    const select = document.getElementById('companyId');
    if (!select) return;

    try {
        const response = await fetch('/api/companies');
        const result = await response.json();
        const companies = result.success && Array.isArray(result.data) ? result.data : [];

        select.innerHTML = '<option value="">Select company</option>';
        companies.forEach((company) => {
            const option = document.createElement('option');
            option.value = company.id;
            option.textContent = company.name;
            select.appendChild(option);
        });
    } catch (error) {
        console.error('Error loading companies:', error);
    }
}

function getEditUserIdFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const id = params.get('edit');
    return id && String(id).trim() ? String(id).trim() : null;
}

function getViewUserIdFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const id = params.get('view');
    return id && String(id).trim() ? String(id).trim() : null;
}

function getInitials(name) {
    return String(name || '').trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || '?';
}

function hasValidPhoto(photo) {
    const value = String(photo || '').trim();
    return value.length > 0 && value !== 'null' && value !== 'undefined';
}

function showPhotoInitials(img, initialsEl, name) {
    if (img) {
        img.hidden = true;
        img.removeAttribute('src');
        img.onerror = null;
    }
    if (initialsEl) {
        initialsEl.textContent = getInitials(name);
        initialsEl.hidden = false;
    }
}

function setPhotoInContainer(wrap, img, initialsEl, photo, name) {
    if (!wrap) return;

    const displayName = String(name || '').trim();
    const validPhoto = hasValidPhoto(photo);

    if (!validPhoto && !displayName) {
        hidePhotoInContainer(wrap, img, initialsEl);
        return;
    }

    wrap.hidden = false;
    wrap.setAttribute('aria-hidden', 'false');

    if (validPhoto && img) {
        img.onerror = () => showPhotoInitials(img, initialsEl, displayName);
        img.onload = () => {
            img.onerror = null;
        };
        img.src = photo;
        img.alt = displayName ? `Photo of ${displayName}` : 'User photo';
        img.hidden = false;
        if (initialsEl) initialsEl.hidden = true;
    } else {
        showPhotoInitials(img, initialsEl, displayName);
    }
}

function hidePhotoInContainer(wrap, img, initialsEl) {
    if (!wrap) return;
    wrap.hidden = true;
    wrap.setAttribute('aria-hidden', 'true');
    if (img) {
        img.onerror = null;
        img.onload = null;
        img.removeAttribute('src');
        img.hidden = true;
    }
    if (initialsEl) {
        initialsEl.textContent = '';
        initialsEl.hidden = true;
    }
}

function updateUserHeaderPhoto(photo, name) {
    setPhotoInContainer(
        document.getElementById('userHeaderPhotoWrap'),
        document.getElementById('userHeaderPhotoImg'),
        document.getElementById('userHeaderPhotoInitials'),
        photo,
        name
    );
}

function hideUserHeaderPhoto() {
    hidePhotoInContainer(
        document.getElementById('userHeaderPhotoWrap'),
        document.getElementById('userHeaderPhotoImg'),
        document.getElementById('userHeaderPhotoInitials')
    );
}

function updateUserFieldPhoto(photo, name) {
    setPhotoInContainer(
        document.getElementById('userFieldPhotoWrap'),
        document.getElementById('userFieldPhotoImg'),
        document.getElementById('userFieldPhotoInitials'),
        photo,
        name
    );
}

function hideUserFieldPhoto() {
    hidePhotoInContainer(
        document.getElementById('userFieldPhotoWrap'),
        document.getElementById('userFieldPhotoImg'),
        document.getElementById('userFieldPhotoInitials')
    );
}

function rememberEnglishLabel(el, english) {
    if (!el || !english) return;
    el.setAttribute('data-ssd-en', english);
}

function setFormActionsMode(mode) {
    const editActions = document.getElementById('formActionsEdit');
    const viewActions = document.getElementById('formActionsView');
    if (editActions) editActions.style.display = mode === 'view' ? 'none' : '';
    if (viewActions) viewActions.style.display = mode === 'view' ? '' : 'none';
    document.body.classList.toggle('users-view-mode', mode === 'view');
    document.body.classList.toggle('users-edit-mode', mode === 'edit');
}

function setFormReadonly(readonly) {
    if (!form) return;

    const fields = form.querySelectorAll('input, select, textarea');
    fields.forEach((el) => {
        if (el.id === 'photo') {
            el.disabled = readonly;
            return;
        }
        if (readonly) {
            if (el.type === 'checkbox') {
                el.disabled = true;
            } else if (el.tagName === 'SELECT') {
                el.disabled = true;
            } else {
                el.readOnly = true;
            }
        } else {
            if (el.type === 'checkbox') {
                el.disabled = false;
            } else if (el.tagName === 'SELECT') {
                el.disabled = false;
            } else {
                el.readOnly = false;
            }
        }
    });

    const photoFieldGroup = document.getElementById('photoFieldGroup');
    if (photoFieldGroup) photoFieldGroup.style.display = readonly ? 'none' : '';

    const passwordFieldGroup = document.getElementById('passwordFieldGroup');
    if (passwordFieldGroup) passwordFieldGroup.style.display = readonly ? 'none' : '';

    if (form) {
        form.classList.toggle('is-view-mode', readonly);
    }
}

function populateFormFromUser(user) {
    document.getElementById('nome').value = user.nome || '';
    document.getElementById('email').value = user.email || '';
    document.getElementById('telefone').value = user.telefone || '';
    document.getElementById('cargo').value = user.cargo || '';
    document.getElementById('departamento').value = user.departamento || '';
    const companySelect = document.getElementById('companyId');
    if (companySelect) companySelect.value = user.companyId || '';
    const sectorSelect = document.getElementById('sector');
    if (sectorSelect) sectorSelect.value = user.sector || '';
    document.getElementById('dataAdmissao').value = toDateInputValue(user.dataAdmissao);
    document.getElementById('ativo').checked = user.ativo !== false;

    const photoPreview = document.getElementById('photoPreview');
    const photoPreviewImg = document.getElementById('photoPreviewImg');
    if (existingPhoto && photoPreview && photoPreviewImg) {
        photoPreviewImg.src = existingPhoto;
        photoPreview.style.display = 'flex';
        photoPreview.classList.add('is-visible');
    } else if (photoPreview && photoPreviewImg) {
        photoPreview.style.display = 'none';
        photoPreview.classList.remove('is-visible');
        photoPreviewImg.src = '';
    }
}

function toDateInputValue(value) {
    if (!value) return '';
    const d = new Date(value);
    if (isNaN(d.getTime())) return '';
    return d.toISOString().split('T')[0];
}

function setCreateMode() {
    editingUserId = null;
    viewingUserId = null;
    existingPhoto = null;
    validacoes.password.required = true;
    const passwordInput = document.getElementById('password');
    const passwordLabel = document.getElementById('passwordLabel');
    if (passwordInput) {
        passwordInput.required = true;
        passwordInput.placeholder = 'Enter a secure password';
    }
    if (passwordLabel) {
        passwordLabel.innerHTML = '<i class="fas fa-lock"></i> Password *';
        rememberEnglishLabel(passwordLabel, 'Password *');
    }
    const formTitle = document.getElementById('formTitle');
    const formSubtitle = document.getElementById('formSubtitle');
    if (formTitle) {
        formTitle.innerHTML = '<i class="fas fa-user-plus"></i> User Registration';
        rememberEnglishLabel(formTitle, 'User Registration');
    }
    if (formSubtitle) {
        formSubtitle.textContent = 'Fill in the data below to register a new user.';
        rememberEnglishLabel(formSubtitle, 'Fill in the data below to register a new user.');
    }
    const headerPageLabel = document.getElementById('headerPageLabel');
    if (headerPageLabel) {
        headerPageLabel.textContent = 'User Registration';
        rememberEnglishLabel(headerPageLabel, 'User Registration');
    }
    document.title = 'Double-Y Warehouse System - User Registration';
    hideUserHeaderPhoto();
    hideUserFieldPhoto();
    setFormReadonly(false);
    setFormActionsMode('create');
    setDefaultDate();
    updateSubmitButton(false);
}

function scrollUsersEditIntoView() {
    requestAnimationFrame(() => {
        window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
        const formContainer = document.querySelector('.users-page .users-card, .users-page .form-container');
        if (formContainer) {
            formContainer.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    });
}

function setEditMode(user) {
    editingUserId = user.id;
    viewingUserId = null;
    existingPhoto = user.photo || null;
    validacoes.password.required = false;
    const passwordInput = document.getElementById('password');
    const passwordLabel = document.getElementById('passwordLabel');
    if (passwordInput) {
        passwordInput.required = false;
        passwordInput.value = '';
        passwordInput.placeholder = 'Leave blank to keep current password';
    }
    if (passwordLabel) {
        passwordLabel.innerHTML = '<i class="fas fa-lock"></i> Password (optional)';
        rememberEnglishLabel(passwordLabel, 'Password (optional)');
    }
    const formTitle = document.getElementById('formTitle');
    const formSubtitle = document.getElementById('formSubtitle');
    if (formTitle) {
        formTitle.innerHTML = '<i class="fas fa-user-edit"></i> Edit User';
        rememberEnglishLabel(formTitle, 'Edit User');
    }
    if (formSubtitle) {
        const subtitle = user.nome ? `Updating ${user.nome}` : 'Update the user data below and click Save Changes';
        formSubtitle.textContent = subtitle;
        rememberEnglishLabel(formSubtitle, subtitle);
    }
    const headerPageLabel = document.getElementById('headerPageLabel');
    if (headerPageLabel) {
        headerPageLabel.textContent = 'Edit User';
        rememberEnglishLabel(headerPageLabel, 'Edit User');
    }
    document.title = 'Double-Y Warehouse System - Edit User';

    populateFormFromUser(user);
    updateUserHeaderPhoto(existingPhoto, user.nome);
    hideUserFieldPhoto();
    setFormReadonly(false);
    setFormActionsMode('edit');
    updateSubmitButton(true);
}

function setViewMode(user) {
    editingUserId = null;
    viewingUserId = user.id;
    existingPhoto = user.photo || null;
    validacoes.password.required = false;
    const passwordInput = document.getElementById('password');
    const passwordLabel = document.getElementById('passwordLabel');
    if (passwordInput) {
        passwordInput.required = false;
        passwordInput.value = '';
    }
    if (passwordLabel) {
        passwordLabel.innerHTML = '<i class="fas fa-lock"></i> Password';
        rememberEnglishLabel(passwordLabel, 'Password');
    }
    const formTitle = document.getElementById('formTitle');
    const formSubtitle = document.getElementById('formSubtitle');
    if (formTitle) {
        formTitle.innerHTML = '<i class="fas fa-eye"></i> View User';
        rememberEnglishLabel(formTitle, 'View User');
    }
    if (formSubtitle) {
        const subtitle = user.nome || 'Employee details (view only)';
        formSubtitle.textContent = subtitle;
        rememberEnglishLabel(formSubtitle, subtitle);
    }
    const headerPageLabel = document.getElementById('headerPageLabel');
    if (headerPageLabel) {
        headerPageLabel.textContent = 'View User';
        rememberEnglishLabel(headerPageLabel, 'View User');
    }
    document.title = 'Double-Y Warehouse System - View User';

    populateFormFromUser(user);
    hideUserHeaderPhoto();
    updateUserFieldPhoto(existingPhoto, user.nome);
    setFormReadonly(true);
    setFormActionsMode('view');

    const viewEditBtn = document.getElementById('viewEditBtn');
    if (viewEditBtn) {
        viewEditBtn.href = `users.html?edit=${encodeURIComponent(user.id)}`;
    }
}

async function initializePageMode() {
    const viewId = getViewUserIdFromUrl();
    const editId = getEditUserIdFromUrl();
    const userId = viewId || editId;

    if (!userId) {
        setCreateMode();
        return;
    }

    try {
        setLoading(true);
        const response = await fetch(`${API_BASE_URL}/${encodeURIComponent(userId)}`);
        const result = await response.json();
        if (!response.ok || !result.success || !result.data) {
            throw new Error(result.error || 'User not found');
        }
        if (viewId) {
            setViewMode(result.data);
        } else {
            setEditMode(result.data);
        }
    } catch (error) {
        console.error('Error loading user:', error);
        showError(error.message || 'Could not load user.');
        setCreateMode();
    } finally {
        setLoading(false);
    }
}

function updateSubmitButton(isEdit) {
    if (!salvarBtn) return;
    if (isEdit) {
        salvarBtn.innerHTML = '<i class="fas fa-save"></i> Save Changes';
        rememberEnglishLabel(salvarBtn, 'Save Changes');
    } else {
        salvarBtn.innerHTML = '<i class="fas fa-save"></i> Register User';
        rememberEnglishLabel(salvarBtn, 'Register User');
    }
}

// Configurar event listeners
function setupEventListeners() {
    // Form submission
    form.addEventListener('submit', handleFormSubmit);
    
    // Limpar formulário
    limparBtn.addEventListener('click', limparFormulario);

    
    // Fechar modais
    fecharModal.addEventListener('click', () => closeModal(successModal));
    fecharErrorModal.addEventListener('click', () => closeModal(errorModal));
    
    // Fechar modal clicando fora
    successModal.addEventListener('click', (e) => {
        if (e.target === successModal) closeModal(successModal);
    });
    
    errorModal.addEventListener('click', (e) => {
        if (e.target === errorModal) closeModal(errorModal);
    });
    
    // Fechar modal com ESC
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            closeModal(successModal);
            closeModal(errorModal);
        }
    });
}

// Configurar validação do formulário
function setupFormValidation() {
    Object.keys(validacoes).forEach(campo => {
        const input = document.getElementById(campo);
        if (input) {
            // Validação em tempo real
            input.addEventListener('blur', () => validateField(campo));
            input.addEventListener('input', () => clearFieldError(campo));
            input.addEventListener('change', () => clearFieldError(campo));
            
            // Formatação especial para telefone
            if (campo === 'telefone') {
                input.addEventListener('input', formatTelefone);
            }
        }
    });
}

// Definir data padrão (hoje)
function setDefaultDate() {
    const dataInput = document.getElementById('dataAdmissao');
    if (dataInput && !dataInput.value) {
        const hoje = new Date().toISOString().split('T')[0];
        dataInput.value = hoje;
    }
}

// Formatar telefone (padrão Austrália, ex: 04 1234 5678)
function formatTelefone(e) {
    let value = e.target.value.replace(/\D/g, '');

    // Converter formato internacional +61 para formato local 0
    if (value.startsWith('61')) {
        value = '0' + value.slice(2);
    }

    // Limitar a 10 dígitos (números australianos)
    value = value.slice(0, 10);

    if (value.length <= 2) {
        // "0" ou "04"
        value = value;
    } else if (value.length <= 6) {
        // "04 1234"
        value = `${value.slice(0, 2)} ${value.slice(2)}`;
    } else if (value.length <= 8) {
        // "04 1234 56"
        value = `${value.slice(0, 2)} ${value.slice(2, 6)} ${value.slice(6)}`;
    } else {
        // "04 1234 5678"
        value = `${value.slice(0, 2)} ${value.slice(2, 6)} ${value.slice(6)}`;
    }

    e.target.value = value;
}

// Validar campo individual
function validateField(campo) {
    const input = document.getElementById(campo);
    const validacao = validacoes[campo];
    const value = input.value.trim();
    
    // Limpar erro anterior
    clearFieldError(campo);
    
    // Validar campo obrigatório
    if (validacao.required && !value) {
        showFieldError(campo, `${getFieldLabel(campo)} é obrigatório`);
        return false;
    }
    
    // Se campo vazio e não obrigatório, é válido
    if (!value && !validacao.required) {
        return true;
    }

    if (campo === 'password' && editingUserId && !value) {
        return true;
    }
    
    // Validar comprimento mínimo
    if (validacao.minLength && value.length < validacao.minLength) {
        showFieldError(campo, `${getFieldLabel(campo)} deve ter pelo menos ${validacao.minLength} caracteres`);
        return false;
    }
    
    // Validar comprimento máximo
    if (validacao.maxLength && value.length > validacao.maxLength) {
        showFieldError(campo, `${getFieldLabel(campo)} deve ter no máximo ${validacao.maxLength} caracteres`);
        return false;
    }
    
    // Validar padrão
    if (validacao.pattern && !validacao.pattern.test(value)) {
        showFieldError(campo, validacao.message);
        return false;
    }
    
    // Validar valor mínimo (para números)
    if (validacao.min !== undefined && parseFloat(value) < validacao.min) {
        showFieldError(campo, `${getFieldLabel(campo)} deve ser maior que ${validacao.min}`);
        return false;
    }
    
    // Validação específica para data
    if (campo === 'dataAdmissao' && value) {
        const data = new Date(value);
        const hoje = new Date();
        if (data > hoje) {
            showFieldError(campo, 'Data de admissão não pode ser futura');
            return false;
        }
    }
    
    return true;
}

// Mostrar erro no campo
function showFieldError(campo, message) {
    const input = document.getElementById(campo);
    const errorElement = document.getElementById(`${campo}-error`);
    const formGroup = input.closest('.form-group');
    
    formGroup.classList.add('error');
    errorElement.textContent = message;
    errorElement.classList.add('show');
}

// Limpar erro do campo
function clearFieldError(campo) {
    const input = document.getElementById(campo);
    const errorElement = document.getElementById(`${campo}-error`);
    const formGroup = input.closest('.form-group');
    
    formGroup.classList.remove('error');
    errorElement.classList.remove('show');
}

// Obter label do campo
function getFieldLabel(campo) {
    const labels = {
        nome: 'Nome',
        email: 'Email',
        password: 'Senha',
        telefone: 'Telefone',
        cargo: 'Cargo',
        departamento: 'Departamento',
        companyId: 'Company of the User',
        dataAdmissao: 'Data de Admissão'
    };
    return labels[campo] || campo;
}

// Validar todo o formulário
function validateForm() {
    let isValid = true;
    
    Object.keys(validacoes).forEach(campo => {
        if (!validateField(campo)) {
            isValid = false;
        }
    });
    
    return isValid;
}

// Manipular envio do formulário
async function handleFormSubmit(e) {
    e.preventDefault();

    if (viewingUserId) {
        return;
    }
    
    // Validar formulário
    if (!validateForm()) {
        showError('Por favor, corrija os erros no formulário');
        return;
    }
    
    // Preparar dados
    const formData = new FormData(form);
    const photoFile = document.getElementById('photo').files[0];
    let photoBase64 = null;
    
    // Converter foto para base64 se existir
    if (photoFile) {
        photoBase64 = await convertFileToBase64(photoFile);
    }
    
    const dados = {
        nome: formData.get('nome').trim(),
        email: formData.get('email').trim(),
        telefone: formData.get('telefone').trim(),
        cargo: formData.get('cargo').trim(),
        departamento: formData.get('departamento'),
        companyId: formData.get('companyId'),
        sector: formData.get('sector') || null,
        dataAdmissao: formData.get('dataAdmissao') || null,
        ativo: formData.get('ativo') === 'on'
    };

    const passwordValue = formData.get('password');
    if (passwordValue && String(passwordValue).trim()) {
        dados.password = String(passwordValue);
    }

    if (photoBase64) {
        dados.photo = photoBase64;
    } else if (editingUserId && existingPhoto) {
        dados.photo = existingPhoto;
    }
    
    // Enviar dados
    try {
        setLoading(true);
        const isEdit = Boolean(editingUserId);
        const response = await fetch(isEdit ? `${API_BASE_URL}/${editingUserId}` : API_BASE_URL, {
            method: isEdit ? 'PATCH' : 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(dados)
        });
        
        const result = await response.json();
        
        if (response.ok && result.success) {
            showSuccess(result.data, isEdit);
            if (isEdit) {
                setEditMode(result.data);
            } else {
                limparFormulario();
            }
        } else {
            throw new Error(result.error || (isEdit ? 'Error updating user' : 'Error registering user'));
        }
    } catch (error) {
        console.error('Erro:', error);
        showError(error.message);
    } finally {
        setLoading(false);
    }
}

// Mostrar sucesso
function showSuccess(funcionario, isEdit) {
    const photoHtml = funcionario.photo 
        ? `<div style="text-align: center; margin-bottom: 15px;">
             <img src="${funcionario.photo}" alt="Employee photo" 
                  style="max-width: 150px; max-height: 150px; border-radius: 50%; border: 3px solid #667eea; object-fit: cover;">
           </div>`
        : '';
    
    const title = isEdit ? 'User Updated!' : 'Employee Registered!';
    const modalHeader = successModal.querySelector('.modal-header h3');
    if (modalHeader) modalHeader.textContent = title;

    const modalBodyIntro = successModal.querySelector('.modal-body > p');
    if (modalBodyIntro) {
        modalBodyIntro.textContent = isEdit
            ? 'The user has been successfully updated.'
            : 'The employee has been successfully registered in the system.';
    }

    funcionarioInfo.innerHTML = `
        ${photoHtml}
        <h4><i class="fas fa-user"></i> ${isEdit ? 'Updated User Data' : 'Registered User Data'}</h4>
        <p><strong>Nome:</strong> ${funcionario.nome}</p>
        <p><strong>Email:</strong> ${funcionario.email}</p>
        <p><strong>Telefone:</strong> ${funcionario.telefone}</p>
        <p><strong>Cargo:</strong> ${funcionario.cargo}</p>
        <p><strong>Departamento:</strong> ${funcionario.departamento}</p>
        <p><strong>Sector:</strong> ${funcionario.sector ? (window.SectionOptions ? window.SectionOptions.formatSectionLabel(funcionario.sector) : funcionario.sector) : '—'}</p>
        <p><strong>Company:</strong> ${funcionario.companyName || '—'}</p>
        ${funcionario.dataAdmissao ? `<p><strong>Data de Admissão:</strong> ${new Date(funcionario.dataAdmissao).toLocaleDateString('pt-BR')}</p>` : ''}
        <p><strong>Status:</strong> ${funcionario.ativo ? 'Ativo' : 'Inativo'}</p>
        <p><strong>ID:</strong> ${funcionario.id}</p>
    `;
    
    openModal(successModal);
}

// Mostrar erro
function showError(message) {
    errorMessage.textContent = message;
    openModal(errorModal);
}

// Abrir modal
function openModal(modal) {
    if (!modal) return;
    modal.classList.add('show');
    modal.style.display = 'flex';
    document.body.style.overflow = 'hidden';
}

// Fechar modal
function closeModal(modal) {
    if (!modal) return;
    modal.classList.remove('show');
    modal.style.display = 'none';
    document.body.style.overflow = 'auto';
}

// Definir estado de carregamento
function setLoading(loading) {
    if (salvarBtn) salvarBtn.disabled = loading;

    if (!salvarBtn || viewingUserId) return;
    
    if (loading) {
        salvarBtn.classList.add('loading');
        salvarBtn.innerHTML = editingUserId
            ? '<i class="fas fa-spinner fa-spin"></i> Saving...'
            : '<i class="fas fa-spinner fa-spin"></i> Registering...';
    } else {
        salvarBtn.classList.remove('loading');
        updateSubmitButton(Boolean(editingUserId));
    }
}

// Limpar formulário
function limparFormulario() {
    if (viewingUserId) {
        window.location.href = 'pesquisa.html';
        return;
    }

    if (editingUserId) {
        window.location.href = 'users.html';
        return;
    }

    form.reset();
    
    // Limpar preview da foto
    const photoPreview = document.getElementById('photoPreview');
    const photoPreviewImg = document.getElementById('photoPreviewImg');
    if (photoPreview) {
        photoPreview.style.display = 'none';
        photoPreview.classList.remove('is-visible');
        if (photoPreviewImg) photoPreviewImg.src = '';
    }
    
    // Limpar todos os erros
    Object.keys(validacoes).forEach(campo => {
        clearFieldError(campo);
    });
    
    // Definir data padrão
    setDefaultDate();
    
    // Focar no primeiro campo
    document.getElementById('nome').focus();
}

// Preview da foto
function previewPhoto(event) {
    const file = event.target.files[0];
    const preview = document.getElementById('photoPreview');
    const previewImg = document.getElementById('photoPreviewImg');
    
    if (file) {
        // Validar tipo de arquivo
        if (!file.type.startsWith('image/')) {
            showFieldError('photo', 'Please select an image file');
            event.target.value = '';
            return;
        }
        
        // Validar tamanho (máximo 5MB)
        if (file.size > 5 * 1024 * 1024) {
            showFieldError('photo', 'Image size must be less than 5MB');
            event.target.value = '';
            return;
        }
        
        const reader = new FileReader();
        reader.onload = function(e) {
            previewImg.src = e.target.result;
            preview.style.display = 'flex';
            preview.classList.add('is-visible');
            if (editingUserId) {
                const nome = document.getElementById('nome')?.value || '';
                updateUserHeaderPhoto(e.target.result, nome);
            }
        };
        reader.readAsDataURL(file);
        clearFieldError('photo');
    } else {
        preview.style.display = 'none';
        preview.classList.remove('is-visible');
        previewImg.src = '';
    }
}

// Converter arquivo para base64
function convertFileToBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = error => reject(error);
        reader.readAsDataURL(file);
    });
}

// Utilitários
function formatCurrency(value) {
    return new Intl.NumberFormat('pt-BR', {
        style: 'currency',
        currency: 'BRL'
    }).format(value);
}

function formatDate(dateString) {
    return new Date(dateString).toLocaleDateString('pt-BR');
}

// Verificar se a API está disponível
async function checkAPIHealth() {
    try {
        const response = await fetch('/health');
        const result = await response.json();
        
        if (result.status === 'OK') {
            console.log('✅ API está funcionando corretamente');
        } else {
            console.warn('⚠️ API retornou status inesperado:', result);
        }
    } catch (error) {
        console.error('❌ Erro ao conectar com a API:', error);
        showError('Não foi possível conectar com o servidor. Verifique se a API está rodando na porta 3000.');
    }
}

