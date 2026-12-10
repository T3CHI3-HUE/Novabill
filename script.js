// ============================================================
// InvoiceGen - Invoice Generator Application
// Local Storage Auth + Data Persistence
// jsPDF for PDF generation
// ============================================================

// ============================================================
// FIREBASE CONFIG
// ============================================================
const firebaseConfig = {
  apiKey: "AIzaSyDewhhFxAqpTf__mRVaEWQCtqUQcaI4_iU",
  authDomain: "novabill-69a68.firebaseapp.com",
  projectId: "novabill-69a68",
  storageBucket: "novabill-69a68.firebasestorage.app",
  messagingSenderId: "312479977755",
  appId: "1:312479977755:web:fea8bbccb1a8fdd577c3be",
  measurementId: "G-VZ00FLLLH7"
};

let db_firebase = null;
let auth_firebase = null;

// ============================================================
// STATE
// ============================================================
let currentUser = null;
let currentInvoiceId = null;
let allInvoices = [];
let allClients = [];
let userSettings = null;
let logoDataUrl = null;
let confirmCallback = null;

// ============================================================
// LOCAL STORAGE HELPERS
// ============================================================
const DB_KEY = 'invoicegen_db';

function getDB() {
  try {
    return JSON.parse(localStorage.getItem(DB_KEY)) || { users: [], invoices: [], clients: [], settings: [] };
  } catch {
    return { users: [], invoices: [], clients: [], settings: [] };
  }
}

function saveDB(db) {
  localStorage.setItem(DB_KEY, JSON.stringify(db));
}

function generateId() {
  return 'id_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 10);
}

function nowTimestamp() {
  return new Date().toISOString();
}

// ============================================================
// FIREBASE AUTH
// ============================================================
function initFirebase() {
  if (typeof firebase === 'undefined') {
    console.error('Firebase SDK not loaded');
    showAuth();
    return;
  }
  firebase.initializeApp(firebaseConfig);

  // Listen for auth state changes
  firebase.auth().onAuthStateChanged(async (user) => {
    if (user) {
      // User is signed in
      const db = getDB();
      // Find existing user data or create new
      let userData = db.users.find(u => u.id === user.uid);
      if (!userData) {
        // Create user record from Firebase
        userData = {
          id: user.uid,
          name: user.displayName || user.email.split('@')[0] || 'User',
          email: user.email,
          createdAt: nowTimestamp()
        };
        db.users.push(userData);
        // Create default settings with prototype payment account details
        db.settings.push({
          id: generateId(),
          userId: user.uid,
          companyName: userData.name,
          companyEmail: user.email,
          companyPhone: '',
          companyAddress: '',
          companyCity: '',
          companyStateZip: '',
          companyCountry: '',
          currency: 'USD',
          accountHolder: 'Evolution p+w',
          paymentAccounts: [
            { id: generateId(), bankName: 'Providus', accountNumber: '1306897503' },
            { id: generateId(), bankName: 'United Bank of Africa', accountNumber: '1021788922' }
          ],
          createdAt: nowTimestamp()
        });
        saveDB(db);
      }
      currentUser = userData;
      showApp();
      loadUserData();
    } else {
      // User is signed out
      currentUser = null;
      allInvoices = [];
      allClients = [];
      userSettings = null;
      showAuth();
    }
  });
}

function handleLogin(e) {
  e.preventDefault();
  const email = document.getElementById('login-email').value.trim().toLowerCase();
  const password = document.getElementById('login-password').value;
  const btn = e.target.querySelector('button[type="submit"]');
  btn.disabled = true;
  btn.textContent = 'Signing in...';

  firebase.auth().signInWithEmailAndPassword(email, password)
    .then((userCredential) => {
      // Sign-in successful - onAuthStateChanged handles the rest
      showToast('✅ Welcome back!', 'success');
      e.target.reset();
    })
    .catch((error) => {
      showToast(getAuthErrorMessage(error.code), 'error');
    })
    .finally(() => {
      btn.disabled = false;
      btn.textContent = 'Sign In';
    });
}

function handleSignup(e) {
  e.preventDefault();
  const name = document.getElementById('signup-name').value.trim();
  const email = document.getElementById('signup-email').value.trim().toLowerCase();
  const password = document.getElementById('signup-password').value;
  const btn = e.target.querySelector('button[type="submit"]');
  btn.disabled = true;
  btn.textContent = 'Creating account...';

  if (!name) {
    showToast('Please enter your full name', 'error');
    btn.disabled = false;
    btn.textContent = 'Create Account';
    return;
  }
  if (!email || !email.includes('@')) {
    showToast('Please enter a valid email address.', 'error');
    btn.disabled = false;
    btn.textContent = 'Create Account';
    return;
  }
  if (password.length < 6) {
    showToast('Password should be at least 6 characters.', 'error');
    btn.disabled = false;
    btn.textContent = 'Create Account';
    return;
  }

  firebase.auth().createUserWithEmailAndPassword(email, password)
    .then((userCredential) => {
      // Update display name
      return userCredential.user.updateProfile({ displayName: name })
        .then(() => userCredential);
    })
    .then((userCredential) => {
      // Store name in localStorage for reference
      localStorage.setItem('invoicegen_display_name', name);
      showToast('✅ Account created! Welcome to InvoiceGen!', 'success');
      e.target.reset();
    })
    .catch((error) => {
      showToast(getAuthErrorMessage(error.code), 'error');
    })
    .finally(() => {
      btn.disabled = false;
      btn.textContent = 'Create Account';
    });
}

function handleLogout() {
  firebase.auth().signOut().then(() => {
    localStorage.removeItem('invoicegen_session');
    showToast('👋 Logged out successfully', 'success');
  }).catch((error) => {
    showToast('Logout failed: ' + error.message, 'error');
  });
}

function getAuthErrorMessage(code) {
  const messages = {
    'auth/user-not-found': 'No account found with this email.',
    'auth/wrong-password': 'Incorrect password. Please try again.',
    'auth/invalid-credential': 'Invalid email or password.',
    'auth/email-already-in-use': 'An account with this email already exists.',
    'auth/weak-password': 'Password should be at least 6 characters.',
    'auth/invalid-email': 'Please enter a valid email address.',
    'auth/too-many-requests': 'Too many attempts. Please try again later.',
    'auth/network-request-failed': 'Network error. Check your connection.',
    'auth/operation-not-allowed': 'This operation is not allowed.',
    'auth/user-disabled': 'This account has been disabled.',
    'auth/configuration-not-found': 'Email/Password sign-in is not enabled. Please enable it in Firebase Console → Authentication → Sign-in method.',
  };
  return messages[code] || 'Authentication error: ' + code;
}

// ============================================================
// PASSWORD VISIBILITY TOGGLE
// ============================================================
function togglePassword(inputId, btn) {
  const input = document.getElementById(inputId);
  if (!input) return;

  const isPassword = input.type === 'password';
  input.type = isPassword ? 'text' : 'password';

  // Update the eye icon
  const eyeIcon = btn.querySelector('svg');
  if (eyeIcon) {
    if (isPassword) {
      // Password is now visible - show eye-off icon
      eyeIcon.innerHTML = '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18"/>';
    } else {
      // Password is hidden - show eye icon
      eyeIcon.innerHTML = '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 3 3 0 016 0z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.477 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/>';
    }
  }

  // Update tooltip
  btn.title = isPassword ? 'Hide password' : 'Show password';
}

// ============================================================
// VIEW MANAGEMENT
// ============================================================
function showAuth() {
  document.getElementById('auth-view').classList.remove('hidden');
  document.getElementById('app-view').classList.add('hidden');
  document.getElementById('app-view').classList.remove('flex');
}

function showApp() {
  document.getElementById('auth-view').classList.add('hidden');
  document.getElementById('app-view').classList.remove('hidden');
  document.getElementById('app-view').classList.add('flex');
  // Set user info
  const name = currentUser?.name || 'User';
  document.getElementById('sidebar-user-name').textContent = name;
  const initials = name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);
  document.getElementById('topbar-avatar').textContent = initials || 'U';
}

function showSignup() {
  document.getElementById('login-form').classList.add('hidden');
  document.getElementById('signup-form').classList.remove('hidden');
}

function showLogin() {
  document.getElementById('signup-form').classList.add('hidden');
  document.getElementById('login-form').classList.remove('hidden');
}

function showView(view) {
  // Hide all views
  document.querySelectorAll('.view-section').forEach(s => s.classList.add('hidden'));

  // Show selected view
  const viewMap = {
    dashboard: 'dashboard-view',
    invoices: 'invoices-view',
    editor: 'editor-view',
    clients: 'clients-view',
    settings: 'settings-view',
  };

  const el = document.getElementById(viewMap[view]);
  if (el) el.classList.remove('hidden');

  // Update page title
  const titles = {
    dashboard: 'Dashboard',
    invoices: 'Invoices',
    editor: currentInvoiceId ? 'Edit Invoice' : 'New Invoice',
    clients: 'Clients',
    settings: 'Settings',
  };
  document.getElementById('page-title').textContent = titles[view] || 'Dashboard';

  // Update nav active state
  document.querySelectorAll('.nav-btn').forEach(b => {
    b.classList.remove('bg-gray-800', 'text-white');
    if (b.dataset.view === view) {
      b.classList.add('bg-gray-800', 'text-white');
    }
  });

  // Close sidebar on mobile
  document.getElementById('sidebar').classList.add('-translate-x-full');
  document.getElementById('sidebar-overlay').classList.add('hidden');

  // Load data for view
  if (view === 'dashboard') loadDashboard();
  if (view === 'invoices') renderInvoicesTable();
  if (view === 'clients') renderClientsGrid();
  if (view === 'settings') loadSettingsIntoForm();
}

function toggleSidebar() {
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('sidebar-overlay');
  sidebar.classList.toggle('-translate-x-full');
  overlay.classList.toggle('hidden');
}

// ============================================================
// DATA LOADING (Local Storage)
// ============================================================
async function loadUserData() {
  if (!currentUser) return;
  try {
    await Promise.all([loadInvoices(), loadClients(), loadSettings()]);
    loadDashboard();
    renderInvoicesTable();
    renderClientsGrid();
    loadClientSelect();
    loadSettingsIntoEditor();
    loadSettingsIntoForm();
  } catch (error) {
    console.error('Error loading user data:', error);
    showToast('Error loading data: ' + error.message, 'error');
  }
}

async function loadInvoices() {
  if (!currentUser) return;
  try {
    const db = getDB();
    allInvoices = db.invoices
      .filter(inv => inv.userId === currentUser.id)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    // Update nav count
    const countEl = document.getElementById('nav-invoice-count');
    if (allInvoices.length > 0) {
      countEl.textContent = allInvoices.length;
      countEl.classList.remove('hidden');
    } else {
      countEl.classList.add('hidden');
    }
  } catch (error) {
    console.error('Error loading invoices:', error);
  }
}

async function loadClients() {
  if (!currentUser) return;
  try {
    const db = getDB();
    allClients = db.clients
      .filter(c => c.userId === currentUser.id)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  } catch (error) {
    console.error('Error loading clients:', error);
  }
}

async function loadSettings() {
  if (!currentUser) return;
  try {
    const db = getDB();
    const settings = db.settings.filter(s => s.userId === currentUser.id);
    if (settings.length > 0) {
      userSettings = settings[0];
      // Backfill default details for existing users
      let needsUpdate = false;
      if (!userSettings.accountHolder) {
        userSettings.accountHolder = 'Evolution p+w';
        needsUpdate = true;
      }
      // Migrate legacy bankName1/accountNumber1/bankName2/accountNumber2 fields to a paymentAccounts array
      if (!Array.isArray(userSettings.paymentAccounts)) {
        const legacyAccounts = [];
        if (userSettings.bankName1 || userSettings.accountNumber1) {
          legacyAccounts.push({ id: generateId(), bankName: userSettings.bankName1 || '', accountNumber: userSettings.accountNumber1 || '' });
        }
        if (userSettings.bankName2 || userSettings.accountNumber2) {
          legacyAccounts.push({ id: generateId(), bankName: userSettings.bankName2 || '', accountNumber: userSettings.accountNumber2 || '' });
        }
        userSettings.paymentAccounts = legacyAccounts.length > 0
          ? legacyAccounts
          : [
              { id: generateId(), bankName: 'Providus', accountNumber: '1306897503' },
              { id: generateId(), bankName: 'United Bank of Africa', accountNumber: '1021788922' }
            ];
        needsUpdate = true;
      }
      if (needsUpdate) {
        const idx = db.settings.findIndex(s => s.id === userSettings.id);
        if (idx >= 0) {
          db.settings[idx] = { ...db.settings[idx], ...userSettings };
          saveDB(db);
        }
      }
    } else {
      userSettings = null;
    }
  } catch (error) {
    console.error('Error loading settings:', error);
  }
}

// Returns the normalized payment accounts array from settings, merging legacy fields if present
function getPaymentAccounts(settings) {
  if (!settings) return [];
  if (Array.isArray(settings.paymentAccounts)) {
    return settings.paymentAccounts.filter(a => a && (a.bankName || a.accountNumber));
  }
  // Legacy fields (bankName1/accountNumber1/bankName2/accountNumber2)
  const accounts = [];
  if (settings.bankName1 || settings.accountNumber1) {
    accounts.push({ id: generateId(), bankName: settings.bankName1 || '', accountNumber: settings.accountNumber1 || '' });
  }
  if (settings.bankName2 || settings.accountNumber2) {
    accounts.push({ id: generateId(), bankName: settings.bankName2 || '', accountNumber: settings.accountNumber2 || '' });
  }
  return accounts;
}

// ============================================================
// DASHBOARD
// ============================================================
function loadDashboard() {
  if (!allInvoices.length && !allClients.length) {
    document.getElementById('stat-total-invoices').textContent = '0';
    document.getElementById('stat-total-revenue').textContent = '$0.00';
    document.getElementById('stat-outstanding').textContent = '$0.00';
    document.getElementById('stat-total-clients').textContent = '0';
    renderRecentInvoices();
    return;
  }
  const totalInvoices = allInvoices.length;
  const totalRevenue = allInvoices.filter(i => i.status === 'paid').reduce((sum, i) => sum + (i.total || 0), 0);
  const outstanding = allInvoices.filter(i => i.status === 'sent' || i.status === 'overdue').reduce((sum, i) => sum + (i.total || 0), 0);
  const totalClients = allClients.length;

  const currency = userSettings?.currency || 'USD';
  const fmt = (v) => formatCurrency(v, currency);

  document.getElementById('stat-total-invoices').textContent = totalInvoices;

  document.getElementById('stat-total-revenue').textContent = fmt(totalRevenue);
  document.getElementById('stat-outstanding').textContent = fmt(outstanding);
  document.getElementById('stat-total-clients').textContent = totalClients;

  renderRecentInvoices();
}

function renderRecentInvoices() {
  const container = document.getElementById('recent-invoices-list');
  const recent = allInvoices.slice(0, 5);

  if (!recent.length) {
    container.innerHTML = '<div class="p-8 text-center text-gray-400 text-sm">No invoices yet. Click "New Invoice" to get started.</div>';
    return;
  }

  const currency = userSettings?.currency || 'USD';

  container.innerHTML = recent.map(inv => {
    const statusColors = {
      draft: 'bg-gray-100 text-gray-600',
      sent: 'bg-blue-100 text-blue-600',
      paid: 'bg-green-100 text-green-600',
      overdue: 'bg-red-100 text-red-600',
    };
    const statusColor = statusColors[inv.status] || 'bg-gray-100 text-gray-600';
    const clientName = inv.toName || 'Unknown Client';

    return `
      <div class="flex items-center gap-3 p-3 hover:bg-gray-50 rounded-lg transition cursor-pointer" onclick="openInvoice('${inv.id}')">
        <div class="w-9 h-9 bg-indigo-100 text-indigo-600 rounded-lg flex items-center justify-center text-sm font-bold">${clientName.charAt(0).toUpperCase()}</div>
        <div class="flex-1 min-w-0">
          <p class="font-medium text-gray-900 text-sm truncate">${escapeHtml(inv.number || 'INV')}</p>
          <p class="text-xs text-gray-500 truncate">${escapeHtml(clientName)}</p>
        </div>
        <div class="text-right">
          <p class="font-semibold text-gray-900 text-sm">${formatCurrency(inv.total || 0, currency)}</p>
          <span class="inline-block px-2 py-0.5 rounded-full text-xs font-medium ${statusColor}">${inv.status.charAt(0).toUpperCase() + inv.status.slice(1)}</span>
        </div>
      </div>
    `;
  }).join('');
}

// ============================================================
// INVOICES TABLE
// ============================================================
function renderInvoicesTable() {
  const tbody = document.getElementById('invoices-table-body');
  const search = document.getElementById('invoice-search').value.toLowerCase();
  const statusFilter = document.getElementById('invoice-status-filter').value;

  let filtered = allInvoices;

  if (search) {
    filtered = filtered.filter(inv =>
      (inv.number || '').toLowerCase().includes(search) ||
      (inv.toName || '').toLowerCase().includes(search) ||
      (inv.toEmail || '').toLowerCase().includes(search)
    );
  }

  if (statusFilter) {
    filtered = filtered.filter(inv => inv.status === statusFilter);
  }

  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="7" class="px-5 py-10 text-center text-gray-400">No invoices found.</td></tr>`;
    return;
  }

  const currency = userSettings?.currency || 'USD';

  tbody.innerHTML = filtered.map(inv => {
    const statusColors = {
      draft: 'bg-gray-100 text-gray-600',
      sent: 'bg-blue-100 text-blue-600',
      paid: 'bg-green-100 text-green-600',
      overdue: 'bg-red-100 text-red-600',
    };
    const statusColor = statusColors[inv.status] || 'bg-gray-100 text-gray-600';
    const date = inv.date ? formatDate(inv.date) : '—';
    const dueDate = inv.dueDate ? formatDate(inv.dueDate) : '—';

    return `
      <tr class="border-t border-gray-100 hover:bg-gray-50 transition">
        <td class="px-5 py-3 font-medium text-indigo-600">${escapeHtml(inv.number || 'INV')}</td>
        <td class="px-5 py-3">
          <p class="font-medium text-gray-900">${escapeHtml(inv.toName || 'Unknown')}</p>
          <p class="text-xs text-gray-500">${escapeHtml(inv.toEmail || '')}</p>
        </td>
        <td class="px-5 py-3 text-gray-600">${date}</td>
        <td class="px-5 py-3 text-gray-600">${dueDate}</td>
        <td class="px-5 py-3 font-semibold text-gray-900">${formatCurrency(inv.total || 0, currency)}</td>
        <td class="px-5 py-3">
          <span class="inline-block px-2.5 py-1 rounded-full text-xs font-medium ${statusColor}">${inv.status.charAt(0).toUpperCase() + inv.status.slice(1)}</span>
        </td>
        <td class="px-5 py-3">
          <div class="flex items-center justify-end gap-1">
            <button onclick="openInvoice('${inv.id}')" class="p-1.5 text-gray-400 hover:text-indigo-600 transition" title="Edit">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
            </button>
            <button onclick="previewInvoice('${inv.id}')" class="p-1.5 text-gray-400 hover:text-blue-600 transition" title="Preview">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 3 3 0 016 0z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg>
            </button>
            ${inv.status !== 'paid' ? `
            <button onclick="markInvoiceAsPaid('${inv.id}')" class="p-1.5 text-gray-400 hover:text-green-600 transition" title="Mark as Paid">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 9 9 0 0118 0z"/></svg>
            </button>
            ` : ''}
            <button onclick="deleteInvoice('${inv.id}')" class="p-1.5 text-gray-400 hover:text-red-600 transition" title="Delete">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

// ============================================================
// INVOICE EDITOR
// ============================================================
function openNewInvoice() {
  currentInvoiceId = null;
  logoDataUrl = null;
  document.getElementById('editor-title').textContent = 'New Invoice';
  document.getElementById('inv-number').value = generateInvoiceNumber();

  const today = new Date();
  document.getElementById('inv-date').value = formatDateInput(today);
  const dueDate = new Date(today);
  dueDate.setDate(dueDate.getDate() + 30);
  document.getElementById('inv-due-date').value = formatDateInput(dueDate);

  document.getElementById('inv-status').value = 'draft';
  document.getElementById('from-name').value = userSettings?.companyName || '';
  document.getElementById('from-email').value = userSettings?.companyEmail || '';
  document.getElementById('from-phone').value = userSettings?.companyPhone || '';
  document.getElementById('from-address').value = userSettings?.companyAddress || '';
  document.getElementById('from-city').value = userSettings?.companyCity || '';
  document.getElementById('from-state-zip').value = userSettings?.companyStateZip || '';
  document.getElementById('from-country').value = userSettings?.companyCountry || '';
  document.getElementById('from-logo').value = '';
  document.getElementById('to-name').value = '';
  document.getElementById('to-email').value = '';
  document.getElementById('to-phone').value = '';
  document.getElementById('to-address').value = '';
  document.getElementById('to-city').value = '';
  document.getElementById('to-state-zip').value = '';
  document.getElementById('to-country').value = '';
  document.getElementById('save-client-checkbox').checked = false;
  document.getElementById('inv-notes').value = '';
  document.getElementById('inv-terms').value = 'Payment due within 30 days.';
  document.getElementById('discount-type').value = 'percentage';
  document.getElementById('discount-value').value = '0';
  document.getElementById('shipping-cost').value = '0';
  document.getElementById('inv-currency').value = userSettings?.currency || 'USD';
  document.getElementById('client-select').value = '';

  // Reset items
  document.getElementById('items-table-body').innerHTML = '';
  addItemRow();
  addItemRow();

  calculateTotals();
  showView('editor');
}

async function openInvoice(id) {
  try {
    const inv = allInvoices.find(i => i.id === id);
    if (!inv) {
      showToast('Invoice not found', 'error');
      return;
    }

    if (inv.userId !== currentUser.id) {
      showToast('You do not have access to this invoice', 'error');
      return;
    }

    currentInvoiceId = id;
    logoDataUrl = inv.logoDataUrl || null;

    document.getElementById('editor-title').textContent = 'Edit Invoice';
    document.getElementById('inv-number').value = inv.number || '';
    document.getElementById('inv-date').value = inv.date || '';
    document.getElementById('inv-due-date').value = inv.dueDate || '';
    document.getElementById('inv-status').value = inv.status || 'draft';

    document.getElementById('from-name').value = inv.fromName || '';
    document.getElementById('from-email').value = inv.fromEmail || '';
    document.getElementById('from-phone').value = inv.fromPhone || '';
    document.getElementById('from-address').value = inv.fromAddress || '';
    document.getElementById('from-city').value = inv.fromCity || '';
    document.getElementById('from-state-zip').value = inv.fromStateZip || '';
    document.getElementById('from-country').value = inv.fromCountry || '';
    document.getElementById('from-logo').value = inv.fromLogo || '';

    document.getElementById('to-name').value = inv.toName || '';
    document.getElementById('to-email').value = inv.toEmail || '';
    document.getElementById('to-phone').value = inv.toPhone || '';
    document.getElementById('to-address').value = inv.toAddress || '';
    document.getElementById('to-city').value = inv.toCity || '';
    document.getElementById('to-state-zip').value = inv.toStateZip || '';
    document.getElementById('to-country').value = inv.toCountry || '';

    document.getElementById('inv-notes').value = inv.notes || '';
    document.getElementById('inv-terms').value = inv.terms || '';
    document.getElementById('discount-type').value = inv.discountType || 'percentage';
    document.getElementById('discount-value').value = inv.discountValue || 0;
    document.getElementById('shipping-cost').value = inv.shippingCost || 0;
    document.getElementById('inv-currency').value = inv.currency || 'USD';

    // Load items
    const itemsBody = document.getElementById('items-table-body');
    itemsBody.innerHTML = '';
    if (inv.items && inv.items.length) {
      inv.items.forEach(item => addItemRow(item));
    } else {
      addItemRow();
      addItemRow();
    }

    calculateTotals();
    showView('editor');
  } catch (error) {
    console.error('Error opening invoice:', error);
    showToast('Error opening invoice: ' + error.message, 'error');
  }
}

function addItemRow(item = {}) {
  const tbody = document.getElementById('items-table-body');
  const tr = document.createElement('tr');
  tr.className = 'border-t border-gray-100';
  tr.innerHTML = `
    <td class="px-3 min-w-[180px]">
      <input type="text" class="item-desc w-full px-3 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none" placeholder="Description of item or service" value="${escapeAttr(item.description || '')}" style="overflow-wrap:anywhere; word-break:normal;">
    </td>
    <td class="px-3">
      <input type="number" class="item-qty w-full px-2 border border-gray-300 rounded-lg text-sm text-center focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none" min="0" step="1" value="${item.quantity || 1}">
    </td>
    <td class="px-3">
      <input type="number" class="item-price w-full px-2 border border-gray-300 rounded-lg text-sm text-right focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none" min="0" step="0.01" value="${item.unitPrice || 0}">
    </td>
    <td class="px-3">
      <input type="number" class="item-tax w-full px-2 border border-gray-300 rounded-lg text-sm text-right focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none" min="0" step="0.01" value="${item.taxRate || 0}">
    </td>
    <td class="px-3 text-right">
      <span class="item-amount font-semibold text-gray-900 text-sm">$0.00</span>
    </td>
    <td class="px-3 text-center">
      <button onclick="this.closest('tr').remove(); calculateTotals();" class="p-1 text-gray-300 hover:text-red-500 transition" title="Remove item">
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
      </button>
    </td>
  `;

  // Bind input events
  tr.querySelectorAll('input').forEach(input => {
    input.addEventListener('input', calculateTotals);
  });

  tbody.appendChild(tr);
  calculateTotals();
}

function bindItemEvents() {
  // Event delegation for dynamically added items
  document.getElementById('items-table-body').addEventListener('input', (e) => {
    if (e.target.classList.contains('item-desc') ||
        e.target.classList.contains('item-qty') ||
        e.target.classList.contains('item-price') ||
        e.target.classList.contains('item-tax')) {
      calculateTotals();
    }
  });
}

function getItems() {
  const rows = document.querySelectorAll('#items-table-body tr');
  const items = [];
  rows.forEach(row => {
    const desc = row.querySelector('.item-desc').value.trim();
    const qty = parseFloat(row.querySelector('.item-qty').value) || 0;
    const price = parseFloat(row.querySelector('.item-price').value) || 0;
    const tax = parseFloat(row.querySelector('.item-tax').value) || 0;

    if (desc || qty > 0 || price > 0) {
      items.push({
        description: desc,
        quantity: qty,
        unitPrice: price,
        taxRate: tax,
        amount: qty * price,
        taxAmount: (qty * price) * (tax / 100),
        total: (qty * price) + ((qty * price) * (tax / 100))
      });
    }
  });
  return items;
}

function calculateTotals() {
  const items = getItems();
  const subtotal = items.reduce((sum, i) => sum + i.amount, 0);
  const taxTotal = items.reduce((sum, i) => sum + i.taxAmount, 0);

  const discountType = document.getElementById('discount-type').value;
  const discountValue = parseFloat(document.getElementById('discount-value').value) || 0;
  let discountAmount = 0;
  if (discountType === 'percentage') {
    discountAmount = (subtotal * discountValue) / 100;
  } else {
    discountAmount = Math.min(discountValue, subtotal);
  }

  const shipping = parseFloat(document.getElementById('shipping-cost').value) || 0;
  const total = Math.max(0, subtotal - discountAmount + taxTotal + shipping);

  const currency = document.getElementById('inv-currency').value;

  document.getElementById('calc-subtotal').textContent = formatCurrency(subtotal, currency);
  document.getElementById('calc-tax').textContent = formatCurrency(taxTotal, currency);
  document.getElementById('calc-total').textContent = formatCurrency(total, currency);

  // Update item amounts
  const rows = document.querySelectorAll('#items-table-body tr');
  rows.forEach((row, index) => {
    const item = items[index];
    const amountEl = row.querySelector('.item-amount');
    if (item) {
      amountEl.textContent = formatCurrency(item.total, currency);
    } else {
      amountEl.textContent = formatCurrency(0, currency);
    }
  });
}

// ============================================================
// INVOICE SAVE / DELETE
// ============================================================
async function saveInvoice(status) {
  if (!currentUser) return;

  const toName = document.getElementById('to-name').value.trim();
  if (!toName) {
    showToast('Please enter a client name', 'error');
    document.getElementById('to-name').focus();
    return;
  }

  const items = getItems();
  if (!items.length) {
    showToast('Please add at least one item', 'error');
    return;
  }

  const subtotal = items.reduce((sum, i) => sum + i.amount, 0);
  const taxTotal = items.reduce((sum, i) => sum + i.taxAmount, 0);
  const discountType = document.getElementById('discount-type').value;
  const discountValue = parseFloat(document.getElementById('discount-value').value) || 0;
  let discountAmount = 0;
  if (discountType === 'percentage') {
    discountAmount = (subtotal * discountValue) / 100;
  } else {
    discountAmount = Math.min(discountValue, subtotal);
  }
  const shipping = parseFloat(document.getElementById('shipping-cost').value) || 0;
  const total = Math.max(0, subtotal - discountAmount + taxTotal + shipping);

  const invoiceData = {
    userId: currentUser.id,
    number: document.getElementById('inv-number').value.trim() || generateInvoiceNumber(),
    date: document.getElementById('inv-date').value,
    dueDate: document.getElementById('inv-due-date').value,
    status: status || document.getElementById('inv-status').value,

    fromName: document.getElementById('from-name').value.trim(),
    fromEmail: document.getElementById('from-email').value.trim(),
    fromPhone: document.getElementById('from-phone').value.trim(),
    fromAddress: document.getElementById('from-address').value.trim(),
    fromCity: document.getElementById('from-city').value.trim(),
    fromStateZip: document.getElementById('from-state-zip').value.trim(),
    fromCountry: document.getElementById('from-country').value.trim(),
    fromLogo: document.getElementById('from-logo').value.trim(),
    logoDataUrl: logoDataUrl,

    toName: toName,
    toEmail: document.getElementById('to-email').value.trim(),
    toPhone: document.getElementById('to-phone').value.trim(),
    toAddress: document.getElementById('to-address').value.trim(),
    toCity: document.getElementById('to-city').value.trim(),
    toStateZip: document.getElementById('to-state-zip').value.trim(),
    toCountry: document.getElementById('to-country').value.trim(),

    items: items,
    subtotal: subtotal,
    taxTotal: taxTotal,
    discountType: discountType,
    discountValue: discountValue,
    discountAmount: discountAmount,
    shippingCost: shipping,
    total: total,
    currency: document.getElementById('inv-currency').value,

    notes: document.getElementById('inv-notes').value.trim(),
    terms: document.getElementById('inv-terms').value.trim(),

    updatedAt: nowTimestamp()
  };

  try {
    const db = getDB();

    if (currentInvoiceId) {
      // Update existing invoice
      const idx = db.invoices.findIndex(i => i.id === currentInvoiceId);
      if (idx >= 0) {
        db.invoices[idx] = { ...db.invoices[idx], ...invoiceData };
        showToast('✅ Invoice updated successfully', 'success');
      }
    } else {
      // Create new invoice
      invoiceData.id = generateId();
      invoiceData.createdAt = nowTimestamp();
      db.invoices.push(invoiceData);
      currentInvoiceId = invoiceData.id;
      showToast('✅ Invoice saved successfully', 'success');
    }

    // Save client if checkbox checked
    const saveClient = document.getElementById('save-client-checkbox').checked;
    if (saveClient && toName) {
      await saveClientFromInvoice({
        name: toName,
        email: document.getElementById('to-email').value.trim(),
        phone: document.getElementById('to-phone').value.trim(),
        address: document.getElementById('to-address').value.trim(),
        city: document.getElementById('to-city').value.trim(),
        stateZip: document.getElementById('to-state-zip').value.trim(),
        country: document.getElementById('to-country').value.trim(),
      });
    }

    saveDB(db);

    await loadInvoices();
    await loadClients();
    loadClientSelect();
    renderInvoicesTable();
    loadDashboard();

    if (status === 'sent') {
      showView('invoices');
    }
  } catch (error) {
    console.error('Error saving invoice:', error);
    showToast('Error saving invoice: ' + error.message, 'error');
  }
}

async function markInvoiceAsPaid(id) {
  const inv = allInvoices.find(i => i.id === id);
  if (!inv) {
    showToast('Invoice not found', 'error');
    return;
  }

  showConfirmModal(
    'Mark as Paid?',
    `Mark invoice ${inv.number || ''} as paid?`,
    async () => {
      try {
        const db = getDB();
        const idx = db.invoices.findIndex(i => i.id === id);
        if (idx >= 0) {
          db.invoices[idx].status = 'paid';
          db.invoices[idx].paidAt = nowTimestamp();
          db.invoices[idx].updatedAt = nowTimestamp();
          saveDB(db);
          await loadInvoices();
          renderInvoicesTable();
          loadDashboard();
          showToast('✅ Invoice marked as paid', 'success');
        }
      } catch (error) {
        console.error('Error marking invoice as paid:', error);
        showToast('Error marking invoice as paid: ' + error.message, 'error');
      }
    }
  );
}

async function markCurrentInvoiceAsPaid() {
  if (!currentInvoiceId) {
    // Save the invoice first
    await saveInvoice('paid');
    return;
  }

  const inv = allInvoices.find(i => i.id === currentInvoiceId);
  if (!inv) {
    showToast('Invoice not found', 'error');
    return;
  }

  showConfirmModal(
    'Mark as Paid?',
    `Mark invoice ${inv.number || ''} as paid?`,
    async () => {
      try {
        const db = getDB();
        const idx = db.invoices.findIndex(i => i.id === currentInvoiceId);
        if (idx >= 0) {
          db.invoices[idx].status = 'paid';
          db.invoices[idx].paidAt = nowTimestamp();
          db.invoices[idx].updatedAt = nowTimestamp();
          saveDB(db);
          await loadInvoices();
          renderInvoicesTable();
          loadDashboard();
          showToast('✅ Invoice marked as paid', 'success');
        }
      } catch (error) {
        console.error('Error marking invoice as paid:', error);
        showToast('Error marking invoice as paid: ' + error.message, 'error');
      }
    }
  );
}

async function deleteInvoice(id) {
  showConfirmModal(
    'Delete Invoice?',
    'This invoice will be permanently deleted. This action cannot be undone.',
    async () => {
      try {
        const db = getDB();
        db.invoices = db.invoices.filter(i => i.id !== id);
        saveDB(db);
        await loadInvoices();
        renderInvoicesTable();
        loadDashboard();
        showToast('🗑️ Invoice deleted', 'success');
      } catch (error) {
        console.error('Error deleting invoice:', error);
        showToast('Error deleting invoice: ' + error.message, 'error');
      }
    }
  );
}

function generateInvoiceNumber() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `INV-${y}${m}${d}-${rand}`;
}

// ============================================================
// CLIENTS
// ============================================================
function renderClientsGrid() {
  const grid = document.getElementById('clients-grid');

  if (!allClients.length) {
    grid.innerHTML = '<div class="p-10 text-center text-gray-400 text-sm col-span-full">No clients yet. Add your first client to get started.</div>';
    return;
  }

  grid.innerHTML = allClients.map(client => {
    const initials = (client.name || '?').split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);
    return `
      <div class="bg-white rounded-xl shadow-sm border border-gray-100 p-5 hover:shadow-md transition">
        <div class="flex items-start justify-between">
          <div class="w-12 h-12 bg-indigo-100 text-indigo-600 rounded-full flex items-center justify-center font-bold text-lg">${escapeHtml(initials)}</div>
          <div class="flex gap-1">
            <button onclick="editClient('${client.id}')" class="p-1.5 text-gray-400 hover:text-indigo-600 transition" title="Edit">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
            </button>
            <button onclick="deleteClient('${client.id}')" class="p-1.5 text-gray-400 hover:text-red-600 transition" title="Delete">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
            </button>
          </div>
        </div>
        <h3 class="font-semibold text-gray-900 mt-3">${escapeHtml(client.name)}</h3>
        ${client.email ? `<p class="text-sm text-gray-500 truncate">${escapeHtml(client.email)}</p>` : ''}
        ${client.phone ? `<p class="text-sm text-gray-500">${escapeHtml(client.phone)}</p>` : ''}
        ${client.city ? `<p class="text-sm text-gray-400 mt-1">${escapeHtml(client.city)}${client.country ? ', ' + escapeHtml(client.country) : ''}</p>` : ''}
        <div class="mt-3 pt-3 border-t border-gray-100 flex items-center justify-between">
          <span class="text-xs text-gray-400">${client.invoiceCount || 0} invoices</span>
          <button onclick="useClientInInvoice('${client.id}')" class="text-xs text-indigo-600 font-medium hover:underline">Use in Invoice →</button>
        </div>
      </div>
    `;
  }).join('');
}

function openClientModal(client = null) {
  document.getElementById('client-modal-title').textContent = client ? 'Edit Client' : 'Add Client';
  document.getElementById('client-id').value = client?.id || '';
  document.getElementById('client-name').value = client?.name || '';
  document.getElementById('client-email').value = client?.email || '';
  document.getElementById('client-phone').value = client?.phone || '';
  document.getElementById('client-address').value = client?.address || '';
  document.getElementById('client-city').value = client?.city || '';
  document.getElementById('client-state-zip').value = client?.stateZip || '';
  document.getElementById('client-country').value = client?.country || '';

  const modal = document.getElementById('client-modal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeClientModal() {
  const modal = document.getElementById('client-modal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function editClient(id) {
  const client = allClients.find(c => c.id === id);
  if (client) openClientModal(client);
}

async function deleteClient(id) {
  showConfirmModal(
    'Delete Client?',
    'This client will be removed from your saved clients.',
    async () => {
      try {
        const db = getDB();
        db.clients = db.clients.filter(c => c.id !== id);
        saveDB(db);
        await loadClients();
        renderClientsGrid();
        loadClientSelect();
        loadDashboard();
        showToast('🗑️ Client deleted', 'success');
      } catch (error) {
        console.error('Error deleting client:', error);
        showToast('Error deleting client: ' + error.message, 'error');
      }
    }
  );
}

async function handleClientFormSubmit(e) {
  e.preventDefault();
  const id = document.getElementById('client-id').value;
  const name = document.getElementById('client-name').value.trim();
  if (!name) {
    showToast('Please enter a client name', 'error');
    return;
  }
  const clientData = {
    userId: currentUser.id,
    name: name,
    email: document.getElementById('client-email').value.trim(),
    phone: document.getElementById('client-phone').value.trim(),
    address: document.getElementById('client-address').value.trim(),
    city: document.getElementById('client-city').value.trim(),
    stateZip: document.getElementById('client-state-zip').value.trim(),
    country: document.getElementById('client-country').value.trim(),
    updatedAt: nowTimestamp()
  };

  try {
    const db = getDB();

    if (id) {
      const idx = db.clients.findIndex(c => c.id === id);
      if (idx >= 0) {
        db.clients[idx] = { ...db.clients[idx], ...clientData };
        showToast('✅ Client updated successfully', 'success');
      }
    } else {
      clientData.id = generateId();
      clientData.createdAt = nowTimestamp();
      db.clients.push(clientData);
      showToast('✅ Client added successfully', 'success');
    }

    saveDB(db);
    closeClientModal();
    e.target.reset();
    await loadClients();
    renderClientsGrid();
    loadClientSelect();
    loadDashboard();
  } catch (error) {
    console.error('Error saving client:', error);
    showToast('Error saving client: ' + error.message, 'error');
  }
}

async function saveClientFromInvoice(clientData) {
  try {
    const db = getDB();
    // Check if client already exists with same email or name
    const existing = allClients.find(c =>
      (c.email && clientData.email && c.email.toLowerCase() === clientData.email.toLowerCase()) ||
      (c.name.toLowerCase() === clientData.name.toLowerCase())
    );

    if (existing) {
      // Update existing client
      const idx = db.clients.findIndex(c => c.id === existing.id);
      if (idx >= 0) {
        db.clients[idx] = { ...db.clients[idx], ...clientData, updatedAt: nowTimestamp() };
      }
    } else {
      db.clients.push({
        ...clientData,
        id: generateId(),
        userId: currentUser.id,
        createdAt: nowTimestamp(),
        updatedAt: nowTimestamp()
      });
    }
    saveDB(db);
  } catch (error) {
    console.error('Error saving client from invoice:', error);
  }
}

function loadClientSelect() {
  const select = document.getElementById('client-select');
  const currentVal = select.value;
  select.innerHTML = '<option value="">Select saved client...</option>';
  allClients.forEach(client => {
    const opt = document.createElement('option');
    opt.value = client.id;
    opt.textContent = client.name;
    select.appendChild(opt);
  });
  select.value = currentVal;
}

function loadClientToForm() {
  const select = document.getElementById('client-select');
  const clientId = select.value;
  if (!clientId) return;

  const client = allClients.find(c => c.id === clientId);
  if (!client) return;

  document.getElementById('to-name').value = client.name || '';
  document.getElementById('to-email').value = client.email || '';
  document.getElementById('to-phone').value = client.phone || '';
  document.getElementById('to-address').value = client.address || '';
  document.getElementById('to-city').value = client.city || '';
  document.getElementById('to-state-zip').value = client.stateZip || '';
  document.getElementById('to-country').value = client.country || '';
  showToast('👤 Client loaded into invoice', 'success');
}

function useClientInInvoice(id) {
  const client = allClients.find(c => c.id === id);
  if (!client) return;

  openNewInvoice();
  document.getElementById('to-name').value = client.name || '';
  document.getElementById('to-email').value = client.email || '';
  document.getElementById('to-phone').value = client.phone || '';
  document.getElementById('to-address').value = client.address || '';
  document.getElementById('to-city').value = client.city || '';
  document.getElementById('to-state-zip').value = client.stateZip || '';
  document.getElementById('to-country').value = client.country || '';
  showToast('👤 Client loaded into new invoice', 'success');
}

// ============================================================
// SETTINGS
// ============================================================
function loadSettingsIntoForm() {
  if (!userSettings) return;
  document.getElementById('settings-company-name').value = userSettings.companyName || '';
  document.getElementById('settings-company-email').value = userSettings.companyEmail || '';
  document.getElementById('settings-company-phone').value = userSettings.companyPhone || '';
  document.getElementById('settings-company-address').value = userSettings.companyAddress || '';
  document.getElementById('settings-company-city').value = userSettings.companyCity || '';
  document.getElementById('settings-company-state-zip').value = userSettings.companyStateZip || '';
  document.getElementById('settings-company-country').value = userSettings.companyCountry || '';
  document.getElementById('settings-currency').value = userSettings.currency || 'USD';
  document.getElementById('settings-account-holder').value = userSettings.accountHolder || '';
  renderPaymentAccountsForm();
}

function renderPaymentAccountsForm() {
  const container = document.getElementById('accounts-list');
  const accounts = getPaymentAccounts(userSettings);
  container.innerHTML = '';
  if (accounts.length === 0) {
    addPaymentAccountRow();
  } else {
    accounts.forEach((account, index) => addPaymentAccountRow(account, index));
  }
}

function addPaymentAccountRow(account = {}, index = null) {
  const container = document.getElementById('accounts-list');
  const row = document.createElement('div');
  row.className = 'grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-gray-50 rounded-lg border border-gray-200';
  const displayIndex = index === null ? container.children.length : index;
  row.innerHTML = `
    <div>
      <label class="block text-sm font-medium text-gray-700 mb-1">Bank Name ${displayIndex + 1}</label>
      <input type="text" class="account-bank-name w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none" placeholder="Providus" value="${escapeAttr(account.bankName || '')}">
    </div>
    <div>
      <label class="block text-sm font-medium text-gray-700 mb-1">Account Number ${displayIndex + 1}</label>
      <div class="flex gap-2">
        <input type="text" class="account-number w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none" placeholder="1306897503" value="${escapeAttr(account.accountNumber || '')}">
        <button type="button" onclick="removePaymentAccountRow(this)" class="shrink-0 px-2 text-gray-400 hover:text-red-600 transition" title="Remove account">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
        </button>
      </div>
    </div>
  `;
  container.appendChild(row);
}

function removePaymentAccountRow(btn) {
  const container = document.getElementById('accounts-list');
  const row = btn.closest('.grid');
  if (row) {
    row.remove();
    // Re-number remaining rows
    Array.from(container.children).forEach((child, i) => {
      const labels = child.querySelectorAll('label');
      if (labels.length >= 2) {
        labels[0].textContent = 'Bank Name ' + (i + 1);
        labels[1].textContent = 'Account Number ' + (i + 1);
      }
    });
  }
}

function loadSettingsIntoEditor() {
  if (!userSettings) return;
  document.getElementById('from-name').value = userSettings.companyName || '';
  document.getElementById('from-email').value = userSettings.companyEmail || '';
  document.getElementById('from-phone').value = userSettings.companyPhone || '';
  document.getElementById('from-address').value = userSettings.companyAddress || '';
  document.getElementById('from-city').value = userSettings.companyCity || '';
  document.getElementById('from-state-zip').value = userSettings.companyStateZip || '';
  document.getElementById('from-country').value = userSettings.companyCountry || '';
  document.getElementById('inv-currency').value = userSettings.currency || 'USD';
}

async function saveSettings() {
  if (!currentUser) return;

  // Collect dynamic payment accounts from the form
  const accountRows = document.querySelectorAll('#accounts-list .account-bank-name');
  const paymentAccounts = [];
  accountRows.forEach((input) => {
    const row = input.closest('.grid');
    const bankName = input.value.trim();
    const accountNumber = row.querySelector('.account-number').value.trim();
    if (bankName || accountNumber) {
      paymentAccounts.push({ id: generateId(), bankName: bankName, accountNumber: accountNumber });
    }
  });

  const settingsData = {
    userId: currentUser.id,
    companyName: document.getElementById('settings-company-name').value.trim(),
    companyEmail: document.getElementById('settings-company-email').value.trim(),
    companyPhone: document.getElementById('settings-company-phone').value.trim(),
    companyAddress: document.getElementById('settings-company-address').value.trim(),
    companyCity: document.getElementById('settings-company-city').value.trim(),
    companyStateZip: document.getElementById('settings-company-state-zip').value.trim(),
    companyCountry: document.getElementById('settings-company-country').value.trim(),
    currency: document.getElementById('settings-currency').value,
    accountHolder: document.getElementById('settings-account-holder').value.trim(),
    paymentAccounts: paymentAccounts,
    updatedAt: nowTimestamp()
  };

  try {
    const db = getDB();

    if (userSettings?.id) {
      const idx = db.settings.findIndex(s => s.id === userSettings.id);
      if (idx >= 0) {
        db.settings[idx] = { ...db.settings[idx], ...settingsData };
      }
    } else {
      settingsData.id = generateId();
      settingsData.createdAt = nowTimestamp();
      db.settings.push(settingsData);
      userSettings = { id: settingsData.id, ...settingsData };
    }

    saveDB(db);
    await loadSettings();
    loadSettingsIntoEditor();
    showToast('✅ Settings saved successfully', 'success');
  } catch (error) {
    console.error('Error saving settings:', error);
    showToast('Error saving settings: ' + error.message, 'error');
  }
}

// ============================================================
// LOGO UPLOAD
// ============================================================
function handleLogoUpload(e) {
  const file = e.target.files[0];
  if (!file) return;

  if (!file.type.startsWith('image/')) {
    showToast('Please select an image file', 'error');
    return;
  }

  if (file.size > 2 * 1024 * 1024) {
    showToast('Logo must be less than 2MB', 'error');
    return;
  }

  const reader = new FileReader();
  reader.onload = (e) => {
    logoDataUrl = e.target.result;

    document.getElementById('from-logo').value = file.name;
    showToast('✅ Logo uploaded', 'success');
  };
  reader.readAsDataURL(file);
}

// ============================================================
// PREVIEW
// ============================================================
function previewInvoice(id) {
  const inv = allInvoices.find(i => i.id === id);
  if (!inv) return;

  const content = document.getElementById('preview-content');
  content.innerHTML = renderInvoiceHTML(inv);

  const modal = document.getElementById('preview-modal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closePreviewModal() {
  const modal = document.getElementById('preview-modal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function renderInvoiceHTML(inv) {
  const currency = inv.currency || 'USD';
  const statusColors = {
    draft: 'bg-gray-100 text-gray-600',
    sent: 'bg-blue-100 text-blue-600',
    paid: 'bg-green-100 text-green-600',
    overdue: 'bg-red-100 text-red-600',
  };
  const statusColor = statusColors[inv.status] || 'bg-gray-100 text-gray-600';

  // Get user's payment account details from settings
  const accountHolder = userSettings?.accountHolder || 'Evolution p+w';
  const paymentAccounts = getPaymentAccounts(userSettings);

  const itemsRows = (inv.items || []).map(item => `
    <tr class="border-b border-gray-100">
      <td class="text-left overflow-wrap-anywhere word-break-normal align-top font-medium">${escapeHtml(item.description || '')}</td>
      <td class="text-center align-top font-medium">${item.quantity || 0}</td>
      <td class="text-center align-top whitespace-nowrap font-bold text-gray-900">${formatCurrency(item.unitPrice || 0, currency)}</td>
      <td class="text-center align-top font-medium">${item.taxRate || 0}%</td>
      <td class="text-center align-top font-bold text-gray-900 whitespace-nowrap">${formatCurrency(item.total || 0, currency)}</td>
    </tr>
  `).join('');

  return `
    <div class="bg-white rounded-xl shadow-sm border border-gray-200 max-w-3xl mx-auto">
      <!-- Header -->
      <div class="preview-header bg-gray-900 px-5 sm:px-8 py-5 sm:py-6 flex items-start justify-between">
        <div class="text-white">
          ${inv.logoDataUrl ? `<img src="${inv.logoDataUrl}" alt="Logo" class="h-14 w-auto mb-3 object-contain">` : ''}
          ${inv.fromLogo && !inv.logoDataUrl ? `<img src="${escapeAttr(inv.fromLogo)}" alt="Logo" class="h-14 w-auto mb-3 object-contain">` : ''}
          <h2 class="text-2xl font-bold text-white">${escapeHtml(inv.fromName || 'Your Company')}</h2>
          ${inv.fromAddress ? `<p class="text-sm text-gray-300 break-words">${escapeHtml(inv.fromAddress)}</p>` : ''}
          ${inv.fromCity ? `<p class="text-sm text-gray-300 break-words">${escapeHtml(inv.fromCity)}${inv.fromStateZip ? ', ' + escapeHtml(inv.fromStateZip) : ''}${inv.fromCountry ? ', ' + escapeHtml(inv.fromCountry) : ''}</p>` : ''}
          ${inv.fromEmail ? `<p class="text-sm text-gray-300 break-words">${escapeHtml(inv.fromEmail)}</p>` : ''}
          ${inv.fromPhone ? `<p class="text-sm text-gray-300">${escapeHtml(inv.fromPhone)}</p>` : ''}
        </div>
        <div class="text-right">
          <h1 class="text-3xl font-bold text-white">INVOICE</h1>
          <p class="text-lg font-semibold text-white mt-2">${escapeHtml(inv.number || '')}</p>
          <div class="mt-3 space-y-1 text-sm">
            <p class="text-gray-300">Issue Date: <span class="font-medium text-white">${inv.date ? formatDate(inv.date) : '—'}</span></p>
            <p class="text-gray-300">Due Date: <span class="font-medium text-white">${inv.dueDate ? formatDate(inv.dueDate) : '—'}</span></p>
          </div>
          <span class="inline-block mt-3 px-3 py-1 rounded-full text-xs font-semibold ${statusColor}">${inv.status.charAt(0).toUpperCase() + inv.status.slice(1)}</span>
        </div>
      </div>

      <!-- Bill To -->
      <div class="px-5 sm:px-8 py-5 sm:py-6 border-b border-gray-200">
        <div class="bg-gray-50 rounded-lg p-3 sm:p-4">
          <p class="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Bill To</p>
          <h3 class="text-lg font-bold text-gray-900">${escapeHtml(inv.toName || '')}</h3>
          ${inv.toAddress ? `<p class="text-sm text-gray-600 break-words">${escapeHtml(inv.toAddress)}</p>` : ''}
          ${inv.toCity ? `<p class="text-sm text-gray-600 break-words">${escapeHtml(inv.toCity)}${inv.toStateZip ? ', ' + escapeHtml(inv.toStateZip) : ''}${inv.toCountry ? ', ' + escapeHtml(inv.toCountry) : ''}</p>` : ''}
          ${inv.toEmail ? `<p class="text-sm text-gray-600 break-words">${escapeHtml(inv.toEmail)}</p>` : ''}
          ${inv.toPhone ? `<p class="text-sm text-gray-600">${escapeHtml(inv.toPhone)}</p>` : ''}
        </div>
      </div>

      <!-- Items Table (desktop only) -->
      <div class="px-4 sm:px-8 py-4 sm:py-6 overflow-x-auto hidden sm:block">
        <table class="w-full text-sm table-auto min-w-[480px]">
          <thead>
            <tr class="bg-gray-900 text-white">
              <th class="font-semibold text-left min-w-[120px]">Description</th>
              <th class="font-semibold text-center align-top w-[10%]">Qty</th>
              <th class="font-semibold text-center align-top w-[25%]">Unit Price</th>
              <th class="font-semibold text-center align-top w-[12%]">Tax</th>
              <th class="font-semibold text-center align-top w-[29%]">Amount</th>
            </tr>
          </thead>
          <tbody>
            ${itemsRows || '<tr><td colspan="5" class="p-4 text-center text-gray-400">No items</td></tr>'}
          </tbody>
        </table>
      </div>

      <!-- Responsive Items Table for Mobile -->
      <div class="px-4 sm:px-8 py-4 sm:py-6 sm:hidden">
        <div class="rounded-lg border border-gray-200 overflow-hidden">
          ${(inv.items || []).map(item => `
            <div class="p-3 border-b border-gray-100 last:border-b-0">
              <p class="text-sm font-semibold text-gray-900">${escapeHtml(item.description || '')}</p>
              <div class="mt-2 grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span class="text-gray-400">Qty:</span>
                  <span class="font-semibold text-gray-700">${item.quantity || 0}</span>
                </div>
                <div>
                  <span class="text-gray-400">Tax:</span>
                  <span class="font-semibold text-gray-700">${item.taxRate || 0}%</span>
                </div>
                <div>
                  <span class="text-gray-400">Unit Price:</span>
                  <span class="font-bold text-gray-900">${formatCurrency(item.unitPrice || 0, currency)}</span>
                </div>
                <div>
                  <span class="text-gray-400">Amount:</span>
                  <span class="font-bold text-gray-900">${formatCurrency(item.total || 0, currency)}</span>
                </div>
              </div>
            </div>
          `).join('') || '<div class="p-4 text-center text-gray-400 text-sm">No items</div>'}
        </div>
      </div>

      <!-- Totals -->
      <div class="px-5 sm:px-8 pb-5 sm:pb-8">
        <div class="bg-gray-900 rounded-lg p-5 ml-auto w-72 space-y-2">
          <div class="flex items-center justify-center gap-2 text-sm">
            <span class="text-gray-300">Subtotal</span>
            <span class="font-medium text-white">${formatCurrency(inv.subtotal || 0, currency)}</span>
          </div>
          ${inv.discountAmount > 0 ? `
          <div class="flex items-center justify-center gap-2 text-sm">
            <span class="text-gray-300">Discount (${inv.discountType === 'percentage' ? inv.discountValue + '%' : formatCurrency(inv.discountValue, currency)})</span>
            <span class="font-medium text-red-400">-${formatCurrency(inv.discountAmount, currency)}</span>
          </div>` : ''}
          <div class="flex items-center justify-center gap-2 text-sm">
            <span class="text-gray-300">Tax</span>
            <span class="font-medium text-white">${formatCurrency(inv.taxTotal || 0, currency)}</span>
          </div>
          ${inv.shippingCost > 0 ? `
          <div class="flex items-center justify-center gap-2 text-sm">
            <span class="text-gray-300">Shipping</span>
            <span class="font-medium text-white">${formatCurrency(inv.shippingCost, currency)}</span>
          </div>` : ''}
          <div class="flex items-center justify-center gap-2 border-t border-gray-700 pt-2">
            <span class="font-bold text-white">Total</span>
            <span class="text-xl font-bold text-white">${formatCurrency(inv.total || 0, currency)}</span>
          </div>
        </div>
      </div>

      <!-- Notes -->
      ${inv.notes ? `
      <div class="px-5 sm:px-8 pb-4 sm:pb-6">
        <p class="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1">Notes</p>
        <p class="text-sm text-gray-600 whitespace-pre-line">${escapeHtml(inv.notes)}</p>
      </div>` : ''}

    </div>

    <!-- Footer with Payment Details -->
    <div class="bg-gray-900 px-5 sm:px-8 py-4">
      <p class="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Payment Details</p>
      <div class="flex flex-wrap items-center gap-x-6 gap-y-2">
        <p class="text-sm text-gray-300"><span class="font-semibold text-white">Account Holder:</span> ${escapeHtml(accountHolder)}</p>
        ${paymentAccounts.map(acc => `
        <p class="text-sm text-gray-300"><span class="font-semibold text-white">Bank:</span> ${escapeHtml(acc.bankName)}</p>
        <p class="text-sm text-gray-300"><span class="font-semibold text-white">Account No:</span> ${escapeHtml(acc.accountNumber)}</p>
        `).join('')}
      </div>
    </div>
  `;
}

// ============================================================
// PDF GENERATION
// ============================================================
function generatePDF() {
  // Get current invoice data from form
  const invoiceData = getInvoiceDataFromForm();
  if (!invoiceData) return;

  try {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();

    // Colors
    const primaryColor = [79, 70, 229]; // indigo-600
    const grayColor = [107, 114, 128];
    const lightGray = [243, 244, 246];
    const darkColor = [17, 24, 39];
    const whiteColor = [255, 255, 255];
    const lightTextColor = [243, 244, 246]; // gray-100 for dark backgrounds

    // Header
    const headerHeight = 75;
    doc.setFillColor(...darkColor);
    doc.rect(0, 0, 210, headerHeight, 'F');
    doc.setTextColor(...whiteColor);
    doc.setFontSize(24);
    doc.setFont('helvetica', 'bold');
    doc.text('INVOICE', 14, 16);

    doc.setFontSize(12);
    doc.setFont('helvetica', 'normal');
    doc.text(invoiceData.number || '', 196, 16, { align: 'right' });

    // Company info (on dark header - use light text, wrap within header)
    doc.setTextColor(...whiteColor);
    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text(invoiceData.fromName || 'Your Company', 14, 30);

    doc.setFontSize(11);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...lightTextColor);

    let y = 36;
    if (invoiceData.fromAddress) {
      const addrLines = doc.splitTextToSize(invoiceData.fromAddress, 120);
      doc.text(addrLines, 14, y);
      y += addrLines.length * 5;
    }
    if (invoiceData.fromCity) {
      const cityLine = [invoiceData.fromCity, invoiceData.fromStateZip, invoiceData.fromCountry].filter(Boolean).join(', ');
      const cityLines = doc.splitTextToSize(cityLine, 120);
      doc.text(cityLines, 14, y);
      y += cityLines.length * 5;
    }
    if (invoiceData.fromEmail) {
      const emailLines = doc.splitTextToSize(invoiceData.fromEmail, 120);
      doc.text(emailLines, 14, y);
      y += emailLines.length * 5;
    }
    if (invoiceData.fromPhone) { doc.text(invoiceData.fromPhone, 14, y); y += 5; }

    // Invoice meta (right side) - on dark header use light text
    let metaY = 30;
    doc.setFontSize(11);
    doc.setTextColor(...lightTextColor);
    doc.setFont('helvetica', 'normal');

    doc.text('Issue Date:', 140, metaY);
    doc.setTextColor(...whiteColor);
    doc.setFont('helvetica', 'bold');
    doc.text(invoiceData.date ? formatDate(invoiceData.date) : '—', 196, metaY, { align: 'right' });
    metaY += 6;

    doc.setTextColor(...lightTextColor);
    doc.setFont('helvetica', 'normal');
    doc.text('Due Date:', 140, metaY);
    doc.setTextColor(...whiteColor);
    doc.setFont('helvetica', 'bold');
    doc.text(invoiceData.dueDate ? formatDate(invoiceData.dueDate) : '—', 196, metaY, { align: 'right' });
    metaY += 6;

    doc.setTextColor(...lightTextColor);
    doc.setFont('helvetica', 'normal');
    doc.text('Status:', 140, metaY);
    doc.setTextColor(...whiteColor);
    doc.setFont('helvetica', 'bold');
    doc.text((invoiceData.status || 'draft').charAt(0).toUpperCase() + (invoiceData.status || 'draft').slice(1), 196, metaY, { align: 'right' });

    // Bill To section - dynamic height based on content
    let billY = Math.max(y + 15, metaY + 15, headerHeight + 10);

    // Calculate bill content height first
    const billFields = [];
    if (invoiceData.toAddress) billFields.push(invoiceData.toAddress);
    if (invoiceData.toCity) billFields.push([invoiceData.toCity, invoiceData.toStateZip, invoiceData.toCountry].filter(Boolean).join(', '));
    if (invoiceData.toEmail) billFields.push(invoiceData.toEmail);
    if (invoiceData.toPhone) billFields.push(invoiceData.toPhone);

    let billContentHeight = 12; // BILL TO label + name line
    billFields.forEach(field => {
      const lines = doc.splitTextToSize(field, 170);
      billContentHeight += lines.length * 5;
    });

    const billBoxHeight = Math.max(32, billContentHeight + 8);

    doc.setFillColor(...lightGray);
    doc.roundedRect(14, billY - 5, 182, billBoxHeight, 2, 2, 'F');
    doc.setTextColor(...grayColor);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text('BILL TO', 18, billY);

    doc.setTextColor(...darkColor);
    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    doc.text(invoiceData.toName || '', 18, billY + 8);

    doc.setFontSize(11);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...grayColor);
    let by = billY + 14;
    if (invoiceData.toAddress) {
      const addrLines = doc.splitTextToSize(invoiceData.toAddress, 170);
      doc.text(addrLines, 18, by);
      by += addrLines.length * 5;
    }
    if (invoiceData.toCity) {
      const cityLine = [invoiceData.toCity, invoiceData.toStateZip, invoiceData.toCountry].filter(Boolean).join(', ');
      const cityLines = doc.splitTextToSize(cityLine, 170);
      doc.text(cityLines, 18, by);
      by += cityLines.length * 5;
    }
    if (invoiceData.toEmail) {
      const emailLines = doc.splitTextToSize(invoiceData.toEmail, 170);
      doc.text(emailLines, 18, by);
      by += emailLines.length * 5;
    }
    if (invoiceData.toPhone) { doc.text(invoiceData.toPhone, 18, by); by += 5; }

    // Items table
    const startY = Math.max(by + 10, billY + billBoxHeight + 5);
    const items = invoiceData.items || [];
    const tableRows = items.map(item => [
      item.description || '',
      String(item.quantity || 0),
      formatCurrency(item.unitPrice || 0, invoiceData.currency),
      (item.taxRate || 0) + '%',
      formatCurrency(item.total || 0, invoiceData.currency)
    ]);

    doc.autoTable({
      startY: startY,
      head: [['Description', 'Qty', 'Unit Price', 'Tax', 'Amount']],
      body: tableRows,
      theme: 'striped',
      headStyles: {
        fillColor: primaryColor,
        textColor: [255, 255, 255],
        fontSize: 12,
        fontStyle: 'bold',
        cellPadding: 2,
      },
      styles: {
        fontSize: 11,
        cellPadding: 1,
        textColor: darkColor,
        overflow: 'linebreak',
        fontStyle: 'normal',
      },
      columnStyles: {
        0: { cellWidth: 55, halign: 'left' },
        1: { cellWidth: 12, halign: 'center' },
        2: { cellWidth: 45, halign: 'center', fontStyle: 'bold' },
        3: { cellWidth: 15, halign: 'center' },
        4: { cellWidth: 45, halign: 'center', fontStyle: 'bold' },
      },
      margin: { left: 14, right: 14 },
      pageBreak: 'auto',
      rowPageBreak: true,
    });

    // Totals
    const pageHeight = doc.internal.pageSize.height || 297;
    const bottomMargin = 40;
    let totalY = doc.lastAutoTable.finalY + 10;
    const rightX = 196;

    // Totals box on dark background - sized to fit all rows incl. larger Total font
    const totalsBoxHeight = 34 + (invoiceData.discountAmount > 0 ? 8 : 0) + (invoiceData.shippingCost > 0 ? 8 : 0);

    // If totals block won't fit on current page, start a new page so Total stays visible
    if (totalY + totalsBoxHeight > pageHeight - bottomMargin) {
      doc.addPage();
      totalY = 30;
    }

    doc.setFillColor(...darkColor);
    doc.roundedRect(120, totalY - 8, 76, totalsBoxHeight, 3, 3, 'F');

    doc.setFontSize(12);
    doc.setTextColor(...lightTextColor);
    doc.setFont('helvetica', 'normal');
    doc.text('Subtotal:', 126, totalY);
    doc.setTextColor(...whiteColor);
    doc.setFont('helvetica', 'bold');
    doc.text(formatCurrency(invoiceData.subtotal || 0, invoiceData.currency), 158, totalY, { align: 'center' });
    totalY += 6;

    if (invoiceData.discountAmount > 0) {
      doc.setTextColor(...lightTextColor);
      doc.setFont('helvetica', 'normal');
      doc.text('Discount:', 126, totalY);
      doc.setTextColor(248, 113, 113);
      doc.setFont('helvetica', 'bold');
      doc.text('-' + formatCurrency(invoiceData.discountAmount, invoiceData.currency), 158, totalY, { align: 'center' });
      totalY += 6;
    }

    doc.setTextColor(...lightTextColor);
    doc.setFont('helvetica', 'normal');
    doc.text('Tax:', 126, totalY);
    doc.setTextColor(...whiteColor);
    doc.setFont('helvetica', 'bold');
    doc.text(formatCurrency(invoiceData.taxTotal || 0, invoiceData.currency), 158, totalY, { align: 'center' });
    totalY += 6;

    if (invoiceData.shippingCost > 0) {
      doc.setTextColor(...lightTextColor);
      doc.setFont('helvetica', 'normal');
      doc.text('Shipping:', 126, totalY);
      doc.setTextColor(...whiteColor);
      doc.setFont('helvetica', 'bold');
      doc.text(formatCurrency(invoiceData.shippingCost, invoiceData.currency), 158, totalY, { align: 'center' });
      totalY += 6;
    }

    // Total line
    doc.setDrawColor(...primaryColor);
    doc.setLineWidth(0.5);
    doc.line(126, totalY - 2, 190, totalY - 2);
    doc.setTextColor(...whiteColor);
    doc.setFontSize(15);
    doc.setFont('helvetica', 'bold');
    doc.text('Total:', 126, totalY + 5);
    doc.text(formatCurrency(invoiceData.total || 0, invoiceData.currency), 158, totalY + 5, { align: 'center' });

    // Notes and Terms
    let notesY = totalY + 15;
    let notesLines = [];
    if (invoiceData.notes) {
      notesLines = doc.splitTextToSize(invoiceData.notes, 182);
      const notesNeeded = 10 + notesLines.length * 4 + 8;

      // If notes won't fit on current page, start a new page
      if (notesY + notesNeeded > pageHeight - bottomMargin) {
        doc.addPage();
        notesY = 30;
      }
    }

    if (invoiceData.notes) {
      doc.setTextColor(...grayColor);
      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      doc.text('NOTES', 14, notesY);
      notesY += 5;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(11);
      doc.setTextColor(...darkColor);
      doc.text(notesLines, 14, notesY);
      notesY += notesLines.length * 4 + 5;
    }

    // Footer with Payment Details (replaces "Generated with InvoiceGen")
    // Get user's payment account details from settings
    const accountHolder = userSettings?.accountHolder || 'Evolution p+w';
    const paymentAccounts = getPaymentAccounts(userSettings);

    // Build compact single-line account entries so any number of accounts can display
    const accountLines = paymentAccounts.map(acc => {
      const parts = [];
      if (acc.bankName) parts.push(`Bank: ${acc.bankName}`);
      if (acc.accountNumber) parts.push(`Acct No: ${acc.accountNumber}`);
      return parts.join('  •  ');
    }).filter(Boolean);

    // Footer height scales with the number of accounts
    const footerContentLines = accountLines.length + 1; // account holder + each account line
    const footerHeight = Math.max(38, 18 + footerContentLines * 5 + 6);

    // Place footer after content, check if it fits on current page
    const contentBottomY = invoiceData.notes ? notesY : totalY + 5;
    const footerStartY = contentBottomY + 15;
    const footerBottomY = footerStartY + footerHeight;

    if (footerBottomY > pageHeight - 20) {
      doc.addPage();
    }

    // Dark footer background - positioned after content, not pinned to page bottom
    doc.setFillColor(...darkColor);
    doc.rect(0, footerStartY - 8, 210, footerHeight, 'F');

    doc.setTextColor(...lightTextColor);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.text('PAYMENT DETAILS', 14, footerStartY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(...whiteColor);

    let fy = footerStartY + 6;
    doc.text(`Account Holder: ${accountHolder}`, 14, fy);
    fy += 5;

    accountLines.forEach(line => {
      doc.text(line, 14, fy);
      fy += 5;
    });

    // Save PDF
    const fileName = `${invoiceData.number || 'invoice'}.pdf`;
    doc.save(fileName);
    showToast('📄 PDF generated successfully', 'success');
  } catch (error) {
    console.error('Error generating PDF:', error);
    showToast('Error generating PDF: ' + error.message, 'error');
  }
}

function getInvoiceDataFromForm() {
  const toName = document.getElementById('to-name').value.trim();
  if (!toName) {
    showToast('Please enter a client name', 'error');
    return null;
  }

  const items = getItems();
  if (!items.length) {
    showToast('Please add at least one item', 'error');
    return null;
  }

  const subtotal = items.reduce((sum, i) => sum + i.amount, 0);
  const taxTotal = items.reduce((sum, i) => sum + i.taxAmount, 0);
  const discountType = document.getElementById('discount-type').value;
  const discountValue = parseFloat(document.getElementById('discount-value').value) || 0;
  let discountAmount = 0;
  if (discountType === 'percentage') {
    discountAmount = (subtotal * discountValue) / 100;
  } else {
    discountAmount = Math.min(discountValue, subtotal);
  }
  const shipping = parseFloat(document.getElementById('shipping-cost').value) || 0;
  const total = Math.max(0, subtotal - discountAmount + taxTotal + shipping);

  return {
    number: document.getElementById('inv-number').value.trim(),
    date: document.getElementById('inv-date').value,
    dueDate: document.getElementById('inv-due-date').value,
    status: document.getElementById('inv-status').value,
    fromName: document.getElementById('from-name').value.trim(),
    fromEmail: document.getElementById('from-email').value.trim(),
    fromPhone: document.getElementById('from-phone').value.trim(),
    fromAddress: document.getElementById('from-address').value.trim(),
    fromCity: document.getElementById('from-city').value.trim(),
    fromStateZip: document.getElementById('from-state-zip').value.trim(),
    fromCountry: document.getElementById('from-country').value.trim(),
    fromLogo: document.getElementById('from-logo').value.trim(),
    logoDataUrl: logoDataUrl,
    toName: toName,
    toEmail: document.getElementById('to-email').value.trim(),
    toPhone: document.getElementById('to-phone').value.trim(),
    toAddress: document.getElementById('to-address').value.trim(),
    toCity: document.getElementById('to-city').value.trim(),
    toStateZip: document.getElementById('to-state-zip').value.trim(),
    toCountry: document.getElementById('to-country').value.trim(),
    items: items,
    subtotal: subtotal,
    taxTotal: taxTotal,
    discountType: discountType,
    discountValue: discountValue,
    discountAmount: discountAmount,
    shippingCost: shipping,
    total: total,
    currency: document.getElementById('inv-currency').value,
    notes: document.getElementById('inv-notes').value.trim(),
    terms: document.getElementById('inv-terms').value.trim(),
  };
}

// ============================================================
// SEND EMAIL (Opens Email App)
// ============================================================
async function sendInvoiceEmail() {
  const invoiceData = getInvoiceDataFromForm();
  if (!invoiceData) return;

  if (!invoiceData.toEmail) {
    showToast('Please enter a client email address', 'error');
    return;
  }

  // Generate PDF blob first
  let pdfBlob = null;
  try {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    // Reuse PDF generation logic
    buildPDF(doc, invoiceData);
    pdfBlob = doc.output('blob');
  } catch (error) {
    console.error('Error generating PDF for email:', error);
    showToast('Error generating PDF: ' + error.message, 'error');
    return;
  }

  const subject = `Invoice ${invoiceData.number} from ${invoiceData.fromName || 'Your Company'}`;
  const body = `Dear ${invoiceData.toName},\n\nPlease find attached invoice ${invoiceData.number} for ${formatCurrency(invoiceData.total, invoiceData.currency)}.\n\nThank you for your business!\n\n${invoiceData.fromName || 'Your Company'}`;

  // Try Web Share API first (opens email app with PDF attached)
  if (navigator.share && navigator.canShare) {
    try {
      const file = new File([pdfBlob], `${invoiceData.number || 'invoice'}.pdf`, { type: 'application/pdf' });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: subject,
          text: body
        });
        showToast('✉️ Email app opened with invoice attached', 'success');

        // Update status to sent
        document.getElementById('inv-status').value = 'sent';
        await saveInvoice('sent');
        return;
      }
    } catch (error) {
      // User cancelled or share failed - fall through to mailto
      console.log('Web Share failed, falling back to mailto:', error);
    }
  }

  // Fallback: open email client with mailto link
  const mailtoUrl = `mailto:${encodeURIComponent(invoiceData.toEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  window.location.href = mailtoUrl;

  // Also trigger PDF download so user can attach it manually
  const downloadLink = document.createElement('a');
  downloadLink.href = URL.createObjectURL(pdfBlob);
  downloadLink.download = `${invoiceData.number || 'invoice'}.pdf`;
  document.body.appendChild(downloadLink);
  downloadLink.click();
  document.body.removeChild(downloadLink);
  URL.revokeObjectURL(downloadLink.href);

  showToast('✉️ Email app opened - please attach the downloaded PDF and send', 'success');

  // Update status to sent
  document.getElementById('inv-status').value = 'sent';
  await saveInvoice('sent');
}

function buildPDF(doc, invoiceData) {
  // Colors
  const primaryColor = [79, 70, 229];
  const grayColor = [107, 114, 128];
  const lightGray = [243, 244, 246];
  const darkColor = [17, 24, 39];
  const whiteColor = [255, 255, 255];
  const lightTextColor = [243, 244, 246]; // gray-100 for dark backgrounds

  // Header
  const headerHeight = 75;
  doc.setFillColor(...darkColor);
  doc.rect(0, 0, 210, headerHeight, 'F');
  doc.setTextColor(...whiteColor);
  doc.setFontSize(24);
  doc.setFont('helvetica', 'bold');
  doc.text('INVOICE', 14, 16);

  doc.setFontSize(12);
  doc.setFont('helvetica', 'normal');
  doc.text(invoiceData.number || '', 196, 16, { align: 'right' });

  // Company info (on dark header - use light text, wrap within header)
  doc.setTextColor(...whiteColor);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(invoiceData.fromName || 'Your Company', 14, 30);

  doc.setFontSize(11);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...lightTextColor);

  let y = 36;
  if (invoiceData.fromAddress) {
    const addrLines = doc.splitTextToSize(invoiceData.fromAddress, 120);
    doc.text(addrLines, 14, y);
    y += addrLines.length * 5;
  }
  if (invoiceData.fromCity) {
    const cityLine = [invoiceData.fromCity, invoiceData.fromStateZip, invoiceData.fromCountry].filter(Boolean).join(', ');
    const cityLines = doc.splitTextToSize(cityLine, 120);
    doc.text(cityLines, 14, y);
    y += cityLines.length * 5;
  }
  if (invoiceData.fromEmail) {
    const emailLines = doc.splitTextToSize(invoiceData.fromEmail, 120);
    doc.text(emailLines, 14, y);
    y += emailLines.length * 5;
  }
  if (invoiceData.fromPhone) { doc.text(invoiceData.fromPhone, 14, y); y += 5; }

  // Invoice meta (right side) - on dark header use light text
  let metaY = 30;
  doc.setFontSize(11);
  doc.setTextColor(...lightTextColor);
  doc.setFont('helvetica', 'normal');

  doc.text('Issue Date:', 140, metaY);
  doc.setTextColor(...whiteColor);
  doc.setFont('helvetica', 'bold');
  doc.text(invoiceData.date ? formatDate(invoiceData.date) : '—', 196, metaY, { align: 'right' });
  metaY += 6;

  doc.setTextColor(...lightTextColor);
  doc.setFont('helvetica', 'normal');
  doc.text('Due Date:', 140, metaY);
  doc.setTextColor(...whiteColor);
  doc.setFont('helvetica', 'bold');
  doc.text(invoiceData.dueDate ? formatDate(invoiceData.dueDate) : '—', 196, metaY, { align: 'right' });
  metaY += 6;

  doc.setTextColor(...lightTextColor);
  doc.setFont('helvetica', 'normal');
  doc.text('Status:', 140, metaY);
  doc.setTextColor(...whiteColor);
  doc.setFont('helvetica', 'bold');
  doc.text((invoiceData.status || 'draft').charAt(0).toUpperCase() + (invoiceData.status || 'draft').slice(1), 196, metaY, { align: 'right' });

  // Bill To section - dynamic height based on content
  let billY = Math.max(y + 15, metaY + 15, headerHeight + 10);

  // Calculate bill content height first
  const billFields = [];
  if (invoiceData.toAddress) billFields.push(invoiceData.toAddress);
  if (invoiceData.toCity) billFields.push([invoiceData.toCity, invoiceData.toStateZip, invoiceData.toCountry].filter(Boolean).join(', '));
  if (invoiceData.toEmail) billFields.push(invoiceData.toEmail);
  if (invoiceData.toPhone) billFields.push(invoiceData.toPhone);

  let billContentHeight = 12; // BILL TO label + name line
  billFields.forEach(field => {
    const lines = doc.splitTextToSize(field, 170);
    billContentHeight += lines.length * 5;
  });

  const billBoxHeight = Math.max(32, billContentHeight + 8);

  doc.setFillColor(...lightGray);
  doc.roundedRect(14, billY - 5, 182, billBoxHeight, 2, 2, 'F');
  doc.setTextColor(...grayColor);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('BILL TO', 18, billY);

  doc.setTextColor(...darkColor);
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text(invoiceData.toName || '', 18, billY + 8);

  doc.setFontSize(11);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...grayColor);
  let by = billY + 14;
  if (invoiceData.toAddress) {
    const addrLines = doc.splitTextToSize(invoiceData.toAddress, 170);
    doc.text(addrLines, 18, by);
    by += addrLines.length * 5;
  }
  if (invoiceData.toCity) {
    const cityLine = [invoiceData.toCity, invoiceData.toStateZip, invoiceData.toCountry].filter(Boolean).join(', ');
    const cityLines = doc.splitTextToSize(cityLine, 170);
    doc.text(cityLines, 18, by);
    by += cityLines.length * 5;
  }
  if (invoiceData.toEmail) {
    const emailLines = doc.splitTextToSize(invoiceData.toEmail, 170);
    doc.text(emailLines, 18, by);
    by += emailLines.length * 5;
  }
  if (invoiceData.toPhone) { doc.text(invoiceData.toPhone, 18, by); by += 5; }

  // Items table
  const startY = Math.max(by + 10, billY + billBoxHeight + 5);
  const items = invoiceData.items || [];
  const tableRows = items.map(item => [
    item.description || '',
    String(item.quantity || 0),
    formatCurrency(item.unitPrice || 0, invoiceData.currency),
    (item.taxRate || 0) + '%',
    formatCurrency(item.total || 0, invoiceData.currency)
  ]);

  doc.autoTable({
    startY: startY,
    head: [['Description', 'Qty', 'Unit Price', 'Tax', 'Amount']],
    body: tableRows,
    theme: 'striped',
    headStyles: {
      fillColor: primaryColor,
      textColor: [255, 255, 255],
      fontSize: 12,
      fontStyle: 'bold',
      cellPadding: 2,
    },
    styles: {
      fontSize: 11,
      cellPadding: 1,
      textColor: darkColor,
      overflow: 'linebreak',
      fontStyle: 'normal',
    },
    columnStyles: {
      0: { cellWidth: 55, halign: 'left' },
      1: { cellWidth: 12, halign: 'center' },
      2: { cellWidth: 45, halign: 'center', fontStyle: 'bold' },
      3: { cellWidth: 15, halign: 'center' },
      4: { cellWidth: 45, halign: 'center', fontStyle: 'bold' },
    },
    margin: { left: 14, right: 14 },
    pageBreak: 'auto',
    rowPageBreak: true,
  });

  // Totals
  const pageHeight = doc.internal.pageSize.height || 297;
  const bottomMargin = 40;
  let totalY = doc.lastAutoTable.finalY + 10;
  const rightX = 196;

  // Totals box on dark background - sized to fit all rows incl. larger Total font
  const totalsBoxHeight = 34 + (invoiceData.discountAmount > 0 ? 8 : 0) + (invoiceData.shippingCost > 0 ? 8 : 0);

  // If totals block won't fit on current page, start a new page so Total stays visible
  if (totalY + totalsBoxHeight > pageHeight - bottomMargin) {
    doc.addPage();
    totalY = 30;
  }

  doc.setFillColor(...darkColor);
  doc.roundedRect(120, totalY - 8, 76, totalsBoxHeight, 3, 3, 'F');

  doc.setFontSize(12);
  doc.setTextColor(...lightTextColor);
  doc.setFont('helvetica', 'normal');
  doc.text('Subtotal:', 126, totalY);
  doc.setTextColor(...whiteColor);
  doc.setFont('helvetica', 'bold');
  doc.text(formatCurrency(invoiceData.subtotal || 0, invoiceData.currency), 158, totalY, { align: 'center' });
  totalY += 6;

  if (invoiceData.discountAmount > 0) {
    doc.setTextColor(...lightTextColor);
    doc.setFont('helvetica', 'normal');
    doc.text('Discount:', 126, totalY);
    doc.setTextColor(248, 113, 113);
    doc.setFont('helvetica', 'bold');
    doc.text('-' + formatCurrency(invoiceData.discountAmount, invoiceData.currency), 158, totalY, { align: 'center' });
    totalY += 6;
  }

  doc.setTextColor(...lightTextColor);
  doc.setFont('helvetica', 'normal');
  doc.text('Tax:', 126, totalY);
  doc.setTextColor(...whiteColor);
  doc.setFont('helvetica', 'bold');
  doc.text(formatCurrency(invoiceData.taxTotal || 0, invoiceData.currency), 158, totalY, { align: 'center' });
  totalY += 6;

  if (invoiceData.shippingCost > 0) {
    doc.setTextColor(...lightTextColor);
    doc.setFont('helvetica', 'normal');
    doc.text('Shipping:', 126, totalY);
    doc.setTextColor(...whiteColor);
    doc.setFont('helvetica', 'bold');
    doc.text(formatCurrency(invoiceData.shippingCost, invoiceData.currency), 158, totalY, { align: 'center' });
    totalY += 6;
  }

  // Total line
  doc.setDrawColor(...primaryColor);
  doc.setLineWidth(0.5);
  doc.line(126, totalY - 2, 190, totalY - 2);
  doc.setTextColor(...whiteColor);
  doc.setFontSize(15);
  doc.setFont('helvetica', 'bold');
  doc.text('Total:', 126, totalY + 5);
  doc.text(formatCurrency(invoiceData.total || 0, invoiceData.currency), 158, totalY + 5, { align: 'center' });

  // Notes and Terms
  let notesY = totalY + 15;
  let notesLines = [];
  if (invoiceData.notes) {
    notesLines = doc.splitTextToSize(invoiceData.notes, 182);
    const notesNeeded = 10 + notesLines.length * 4 + 8;

    // If notes won't fit on current page, start a new page
    if (notesY + notesNeeded > pageHeight - bottomMargin) {
      doc.addPage();
      notesY = 30;
    }
  }

  if (invoiceData.notes) {
    doc.setTextColor(...grayColor);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text('NOTES', 14, notesY);
    notesY += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11);
    doc.setTextColor(...darkColor);
    doc.text(notesLines, 14, notesY);
    notesY += notesLines.length * 4 + 5;
  }

    // Footer with Payment Details (replaces "Generated with InvoiceGen")
    // Get user's payment account details from settings
    const accountHolder = userSettings?.accountHolder || 'Evolution p+w';
    const paymentAccounts = getPaymentAccounts(userSettings);

    // Build compact single-line account entries so any number of accounts can display
    const accountLines = paymentAccounts.map(acc => {
      const parts = [];
      if (acc.bankName) parts.push(`Bank: ${acc.bankName}`);
      if (acc.accountNumber) parts.push(`Acct No: ${acc.accountNumber}`);
      return parts.join('  •  ');
    }).filter(Boolean);

    // Footer height scales with the number of accounts
    const footerContentLines = accountLines.length + 1; // account holder + each account line
    const footerHeight = Math.max(38, 18 + footerContentLines * 5 + 6);

    // Place footer after content, check if it fits on current page
    const contentBottomY = invoiceData.notes ? notesY : totalY + 5;
    const footerStartY = contentBottomY + 15;
    const footerBottomY = footerStartY + footerHeight;

    if (footerBottomY > pageHeight - 20) {
      doc.addPage();
    }

    // Dark footer background - positioned after content, not pinned to page bottom
    doc.setFillColor(...darkColor);
    doc.rect(0, footerStartY - 8, 210, footerHeight, 'F');

    doc.setTextColor(...lightTextColor);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.text('PAYMENT DETAILS', 14, footerStartY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(...whiteColor);

    let fy = footerStartY + 6;
    doc.text(`Account Holder: ${accountHolder}`, 14, fy);
    fy += 5;

    accountLines.forEach(line => {
      doc.text(line, 14, fy);
      fy += 5;
    });
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result;
      const base64 = dataUrl.split(',')[1];
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

// ============================================================
// CONFIRM MODAL
// ============================================================
function showConfirmModal(title, message, callback) {
  document.getElementById('confirm-title').textContent = title;
  document.getElementById('confirm-message').textContent = message;
  confirmCallback = callback;
  const modal = document.getElementById('confirm-modal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeConfirmModal() {
  const modal = document.getElementById('confirm-modal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  confirmCallback = null;
}

// ============================================================
// UI HELPERS
// ============================================================
function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const colors = {
    success: 'bg-green-50 border-green-200 text-green-800',
    error: 'bg-red-50 border-red-200 text-red-800',
    info: 'bg-blue-50 border-blue-200 text-blue-800',
  };
  const icons = {
    success: '✅',
    error: '❌',
    info: 'ℹ️',
  };
  const toast = document.createElement('div');
  toast.className = `flex items-start gap-3 p-4 rounded-xl border shadow-lg ${colors[type] || colors.info} animate-slide-in`;
  toast.innerHTML = `
    <span class="text-lg">${icons[type] || icons.info}</span>
    <p class="text-sm font-medium flex-1">${message}</p>
    <button onclick="this.parentElement.remove()" class="text-gray-400 hover:text-gray-600 ml-2">
      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
    </button>
  `;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(100%)';
    setTimeout(() => toast.remove(), 300);
  }, 4000);
}

function formatCurrency(amount, currency = 'USD') {
  const symbols = {
    USD: '$',
    EUR: '€',
    GBP: '£',
    NGN: '₦',
    CAD: 'C$',
    AUD: 'A$',
  };
  const symbol = symbols[currency] || '$';
  const formatted = Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${symbol}${formatted}`;
}

function formatDate(dateStr) {
  if (!dateStr) return '';
  const date = new Date(dateStr + 'T00:00:00');
  if (isNaN(date)) return dateStr;

  return date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

function formatDateInput(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function escapeHtml(str) {
  if (!str) return '';
  const div = document.createElement('div');
  div.textContent = String(str);
  return div.innerHTML;
}

function escapeAttr(str) {
  if (!str) return '';
  return String(str).replace(/"/g, '"').replace(/'/g, '&#39;').replace(/</g, '<').replace(/>/g, '>');
}

function bindUIEvents() {
  // Close modals when clicking outside
  document.querySelectorAll('.fixed.inset-0').forEach(overlay => {
    // Handled by onclick attributes
  });
}

// ============================================================
// INIT
// ============================================================
document.addEventListener('DOMContentLoaded', () => {
  // Bind auth forms
  document.getElementById('login-form-element').addEventListener('submit', handleLogin);
  document.getElementById('signup-form-element').addEventListener('submit', handleSignup);
  document.getElementById('logout-btn').addEventListener('click', handleLogout);

  // Bind UI events
  bindUIEvents();

  // Add initial item row
  addItemRow();
  addItemRow();

  // Set default dates
  const today = new Date();
  document.getElementById('inv-date').value = formatDateInput(today);
  const dueDate = new Date(today);
  dueDate.setDate(dueDate.getDate() + 30);
  document.getElementById('inv-due-date').value = formatDateInput(dueDate);

  // Generate default invoice number
  document.getElementById('inv-number').value = generateInvoiceNumber();

  // Load saved clients into select
  loadClientSelect();

  // Load settings into editor
  loadSettingsIntoEditor();

  // Load settings into settings view
  loadSettingsIntoForm();

  // Bind item table events
  bindItemEvents();

  // Bind search and filter
  document.getElementById('invoice-search').addEventListener('input', renderInvoicesTable);
  document.getElementById('invoice-status-filter').addEventListener('change', renderInvoicesTable);

  // Bind logo upload
  document.getElementById('from-logo-upload').addEventListener('change', handleLogoUpload);

  // Bind client form
  document.getElementById('client-form').addEventListener('submit', handleClientFormSubmit);

  // Bind discount/shipping recalc
  document.getElementById('discount-type').addEventListener('change', calculateTotals);
  document.getElementById('discount-value').addEventListener('input', calculateTotals);
  document.getElementById('shipping-cost').addEventListener('input', calculateTotals);
  document.getElementById('inv-currency').addEventListener('change', calculateTotals);

  // Bind sidebar mobile
  document.getElementById('menu-btn').addEventListener('click', toggleSidebar);
  document.getElementById('sidebar-overlay').addEventListener('click', toggleSidebar);

  // Bind new invoice buttons
  document.getElementById('new-invoice-top-btn').addEventListener('click', openNewInvoice);

  // Bind nav buttons
  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => showView(btn.dataset.view));
  });

  // Bind confirm modal action
  document.getElementById('confirm-action-btn').addEventListener('click', () => {
    if (confirmCallback) confirmCallback();
    closeConfirmModal();
  });

  // Bind Escape key
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closePreviewModal();
      closeClientModal();
      closeConfirmModal();
    }
  });

  // Initialize Firebase Auth
  initFirebase();
});
