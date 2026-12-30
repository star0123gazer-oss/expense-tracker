/* ==========================================================================
   Expense Tracker — app logic
   Data is saved in the browser's localStorage on this device only.
   ========================================================================== */

(function () {
  'use strict';

  const STORAGE_KEY = 'expense-tracker-v1';
  const DEFAULT_EXPENSE_CATEGORIES = [
    'Food', 'Transport', 'Bills', 'Shopping', 'Health',
    'Education', 'Entertainment', 'Other'
  ];
  const DEFAULT_INCOME_CATEGORIES = ['Salary', 'Freelance', 'Gifts', 'Refund', 'Other'];

  const PALETTE = [
    '#000000', '#f5c400', '#6b5b00', '#b08d00',
    '#4a4636', '#d4a600', '#877000', '#33301e',
    '#e8be00', '#736a3c'
  ];

  const moneyFormatter = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

  const state = {
    transactions: [],
    expenseCategories: DEFAULT_EXPENSE_CATEGORIES.slice(),
    incomeCategories: DEFAULT_INCOME_CATEGORIES.slice(),
    budget: 0,
    theme: null,
    editingId: null
  };

  const el = (id) => document.getElementById(id);

  function uid() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    return String(Date.now()) + '-' + Math.random().toString(36).slice(2, 10);
  }

  function formatMoney(value) {
    const n = Number(value) || 0;
    return (n < 0 ? '-₹' : '₹') + moneyFormatter.format(Math.abs(n));
  }

  function todayLocal() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function currentMonthKey() {
    return todayLocal().slice(0, 7);
  }

  function isValidDateString(str) {
    if (typeof str !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
    const [y, m, d] = str.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
  }

  function formatDisplayDate(str) {
    if (!isValidDateString(str)) return str || '';
    const [y, m, d] = str.split('-').map(Number);
    return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
      .format(new Date(y, m - 1, d));
  }

  function compactDate(str) {
    if (!isValidDateString(str)) return str || '';
    const [y, m, d] = str.split('-').map(Number);
    return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' })
      .format(new Date(y, m - 1, d));
  }

  function categoryColor(name) {
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
      hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
    }
    return PALETTE[hash % PALETTE.length];
  }

  function categoriesFor(type) {
    return type === 'income' ? state.incomeCategories : state.expenseCategories;
  }

  function cleanCategories(list, fallback) {
    if (!Array.isArray(list)) return fallback.slice();
    const cleaned = list
      .filter((c) => typeof c === 'string' && c.trim().length > 0 && c.length <= 24)
      .map((c) => c.trim());
    if (cleaned.length === 0) return fallback.slice();
    return Array.from(new Set(cleaned.concat('Other')));
  }

  function normalizeTransaction(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const type = raw.type === 'income' ? 'income' : 'expense';
    const amount = Number(raw.amount);
    if (!Number.isFinite(amount) || amount <= 0) return null;
    const categories = categoriesFor(type);
    return {
      id: typeof raw.id === 'string' && raw.id ? raw.id : uid(),
      type,
      amount: Math.round(amount * 100) / 100,
      category: categories.includes(raw.category) ? raw.category : 'Other',
      date: isValidDateString(raw.date) ? raw.date : todayLocal(),
      note: typeof raw.note === 'string' ? raw.note.slice(0, 120) : '',
      createdAt: Number(raw.createdAt) || Date.now()
    };
  }

  /* ---------- Storage ---------- */

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return;

      state.expenseCategories = cleanCategories(parsed.expenseCategories || parsed.categories, DEFAULT_EXPENSE_CATEGORIES);
      state.incomeCategories = cleanCategories(parsed.incomeCategories, DEFAULT_INCOME_CATEGORIES);

      const list = Array.isArray(parsed.transactions) ? parsed.transactions
        : Array.isArray(parsed.expenses) ? parsed.expenses : [];
      state.transactions = list.map(normalizeTransaction).filter(Boolean);

      if (typeof parsed.budget === 'number' && Number.isFinite(parsed.budget) && parsed.budget > 0) {
        state.budget = parsed.budget;
      }
      if (parsed.theme === 'light' || parsed.theme === 'dark') {
        state.theme = parsed.theme;
      }
    } catch (err) {
      console.warn('Could not load saved data:', err);
      showToast('Saved data could not be read; starting fresh.');
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        transactions: state.transactions,
        expenseCategories: state.expenseCategories,
        incomeCategories: state.incomeCategories,
        budget: state.budget,
        theme: state.theme
      }));
    } catch (err) {
      console.warn('Could not save data:', err);
      showToast('Could not save data. Browser storage may be full or disabled.');
    }
  }

  /* ---------- Toast ---------- */

  let toastTimer = null;
  function showToast(message) {
    const toast = el('toast');
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.hidden = true; }, 2600);
  }

  /* ---------- Theme ---------- */

  function applyTheme(theme) {
    state.theme = theme;
    document.documentElement.setAttribute('data-theme', theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#080808' : '#F5C400');
    const btn = el('themeToggle');
    btn.textContent = theme === 'dark' ? '☀' : '☾';
    btn.setAttribute('aria-label', theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
    btn.setAttribute('title', theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
  }

  function initTheme() {
    if (!state.theme) {
      const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      state.theme = prefersDark ? 'dark' : 'light';
    }
    applyTheme(state.theme);
  }

  /* ---------- Modal dialog ---------- */

  let lastFocused = null;

  function currentType() {
    const checked = document.querySelector('input[name="txType"]:checked');
    return checked ? checked.value : 'expense';
  }

  function updateCategorySelect() {
    const select = el('category');
    const previous = select.value;
    const list = categoriesFor(currentType());
    select.replaceChildren();
    list.forEach((name) => {
      const option = document.createElement('option');
      option.value = name;
      option.textContent = name;
      select.appendChild(option);
    });
    if (list.includes(previous)) select.value = previous;

    const submit = el('submitBtn');
    if (!state.editingId) {
      submit.textContent = currentType() === 'income' ? 'Record income' : 'Record expense';
    }
  }

  function resetForm() {
    el('expenseForm').reset();
    document.querySelector('input[name="txType"][value="expense"]').checked = true;
    el('date').value = todayLocal();
    state.editingId = null;
    el('modalTitle').textContent = 'Add transaction';
    el('submitBtn').textContent = 'Record expense';
    el('cancelEditBtn').classList.add('hidden');
    el('formError').hidden = true;
    updateCategorySelect();
  }

  function openModal(transaction) {
    lastFocused = document.activeElement;
    resetForm();
    if (transaction) {
      state.editingId = transaction.id;
      const radio = document.querySelector('input[name="txType"][value="' + transaction.type + '"]');
      if (radio) radio.checked = true;
      updateCategorySelect();
      el('amount').value = String(transaction.amount);
      el('category').value = transaction.category;
      el('date').value = transaction.date;
      el('note').value = transaction.note;
      el('modalTitle').textContent = 'Edit transaction';
      el('submitBtn').textContent = 'Save changes';
      el('cancelEditBtn').classList.remove('hidden');
    }
    el('modalBackdrop').hidden = false;
    document.body.style.overflow = 'hidden';
    el('amount').focus();
  }

  function closeModal() {
    el('modalBackdrop').hidden = true;
    document.body.style.overflow = '';
    resetForm();
    const canRestore = lastFocused && lastFocused.isConnected && typeof lastFocused.focus === 'function';
    if (canRestore) lastFocused.focus();
    else el('addBtn').focus();
  }

  function trapFocus(event) {
    const modal = el('modalBackdrop').querySelector('.modal');
    const focusables = Array.from(modal.querySelectorAll('button, input:not([type="hidden"]), select, a[href]'))
      .filter((node) => !node.disabled && node.offsetParent !== null);
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  /* ---------- Rendering: option lists ---------- */

  function renderFilterOptions() {
    const monthFilter = el('filterMonth');
    const prevMonth = monthFilter.value;
    const months = Array.from(new Set(state.transactions.map((t) => t.date.slice(0, 7)))).sort().reverse();
    monthFilter.replaceChildren();
    const allMonths = document.createElement('option');
    allMonths.value = 'all';
    allMonths.textContent = 'All months';
    monthFilter.appendChild(allMonths);
    months.forEach((key) => {
      const [y, m] = key.split('-');
      const option = document.createElement('option');
      option.value = key;
      option.textContent = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' })
        .format(new Date(Number(y), Number(m) - 1, 1));
      monthFilter.appendChild(option);
    });
    monthFilter.value = prevMonth === 'all' || months.includes(prevMonth) ? prevMonth : 'all';

    const catFilter = el('filterCategory');
    const prevCat = catFilter.value;
    const allCats = Array.from(new Set(state.expenseCategories.concat(state.incomeCategories))).sort();
    catFilter.replaceChildren();
    const allOption = document.createElement('option');
    allOption.value = 'all';
    allOption.textContent = 'All categories';
    catFilter.appendChild(allOption);
    allCats.forEach((name) => {
      const option = document.createElement('option');
      option.value = name;
      option.textContent = name;
      catFilter.appendChild(option);
    });
    catFilter.value = prevCat === 'all' || allCats.includes(prevCat) ? prevCat : 'all';
  }

  /* ---------- Rendering: dashboard ---------- */

  function periodTransactions(type) {
    const period = el('chartPeriod').value;
    return state.transactions.filter((t) => {
      if (type && t.type !== type) return false;
      if (period === 'month' && t.date.slice(0, 7) !== currentMonthKey()) return false;
      return true;
    });
  }

  function groupByCategory(list) {
    const map = new Map();
    list.forEach((t) => map.set(t.category, (map.get(t.category) || 0) + t.amount));
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }

  function renderPie(donutId, legendId, emptyId, entries, total, caption) {
    const wrap = el(donutId);
    const legend = el(legendId);
    const empty = el(emptyId);
    wrap.replaceChildren();
    legend.replaceChildren();

    if (entries.length === 0 || total <= 0) {
      empty.hidden = false;
      empty.textContent = el('chartPeriod').value === 'month'
        ? 'Nothing recorded this month.'
        : 'Nothing recorded yet.';
      return;
    }
    empty.hidden = true;

    const SVG_NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 42 42');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', caption + ': ' + entries.map(([c, a]) => c + ' ' + formatMoney(a)).join(', '));

    const ring = document.createElementNS(SVG_NS, 'circle');
    ring.setAttribute('cx', '21');
    ring.setAttribute('cy', '21');
    ring.setAttribute('r', '15.9155');
    ring.setAttribute('fill', 'none');
    ring.setAttribute('stroke-width', '6');
    ring.setAttribute('class', 'progress-track');
    svg.appendChild(ring);

    let cumulative = 0;
    entries.forEach(([category, amount]) => {
      const pct = (amount / total) * 100;
      const segment = document.createElementNS(SVG_NS, 'circle');
      segment.setAttribute('cx', '21');
      segment.setAttribute('cy', '21');
      segment.setAttribute('r', '15.9155');
      segment.setAttribute('fill', 'none');
      segment.setAttribute('stroke', categoryColor(category));
      segment.setAttribute('stroke-width', '6');
      segment.setAttribute('stroke-dasharray', pct + ' ' + (100 - pct));
      segment.setAttribute('stroke-dashoffset', String(-cumulative));
      svg.appendChild(segment);
      cumulative += pct;
    });
    wrap.appendChild(svg);

    const center = document.createElement('div');
    center.className = 'donut-center';
    const label = document.createElement('span');
    label.textContent = caption;
    const value = document.createElement('strong');
    value.textContent = formatMoney(total);
    center.appendChild(label);
    center.appendChild(value);
    wrap.appendChild(center);

    entries.forEach(([category, amount]) => {
      const li = document.createElement('li');
      li.className = 'legend-row';

      const dot = document.createElement('span');
      dot.className = 'legend-dot';
      dot.style.background = categoryColor(category);

      const name = document.createElement('span');
      name.className = 'legend-name';
      name.textContent = category;

      const val = document.createElement('span');
      val.className = 'legend-value';
      val.textContent = formatMoney(amount);
      const pct = document.createElement('span');
      pct.className = 'legend-pct';
      pct.textContent = Math.round((amount / total) * 100) + '%';
      val.appendChild(pct);

      li.appendChild(dot);
      li.appendChild(name);
      li.appendChild(val);
      legend.appendChild(li);
    });
  }

  function renderDashboard() {
    const incomeList = periodTransactions('income');
    const expenseList = periodTransactions('expense');
    const income = incomeList.reduce((s, t) => s + t.amount, 0);
    const expenses = expenseList.reduce((s, t) => s + t.amount, 0);

    el('totalIncome').textContent = formatMoney(income);
    el('totalExpense').textContent = formatMoney(expenses);
    el('totalBalance').textContent = formatMoney(income - expenses);

    const expenseEntries = groupByCategory(expenseList);
    el('topCategory').textContent = expenseEntries.length > 0 ? expenseEntries[0][0] : '—';

    renderPie('expenseDonut', 'expenseLegend', 'expenseChartEmpty',
      expenseEntries, expenses, 'Expenses');
    renderPie('incomeDonut', 'incomeLegend', 'incomeChartEmpty',
      groupByCategory(incomeList), income, 'Income');

    renderBudget();
  }

  function renderBudget() {
    const input = el('budgetInput');
    if (document.activeElement !== input) {
      input.value = state.budget > 0 ? String(state.budget) : '';
    }

    const status = el('budgetStatus');
    const bar = el('budgetBar');
    const track = el('budgetProgress');
    status.classList.remove('over', 'near');
    bar.classList.remove('over', 'near');

    if (state.budget <= 0) {
      status.textContent = 'Set a monthly limit to keep track.';
      bar.style.width = '0%';
      track.setAttribute('aria-valuenow', '0');
      return;
    }

    const spent = state.transactions
      .filter((t) => t.type === 'expense' && t.date.slice(0, 7) === currentMonthKey())
      .reduce((sum, t) => sum + t.amount, 0);
    const ratio = spent / state.budget;
    const pct = Math.min(100, Math.round(ratio * 100));
    bar.style.width = pct + '%';
    track.setAttribute('aria-valuenow', String(pct));

    if (spent > state.budget) {
      status.textContent = formatMoney(spent - state.budget) + ' over your ' + formatMoney(state.budget) + ' limit.';
      status.classList.add('over');
      bar.classList.add('over');
    } else {
      status.textContent = formatMoney(state.budget - spent) + ' left of ' + formatMoney(state.budget) + ' this month.';
      if (ratio >= 0.8) {
        status.classList.add('near');
        bar.classList.add('near');
      }
    }
  }

  /* ---------- Rendering: ledger ---------- */

  function sortedTransactions() {
    return state.transactions.slice().sort((a, b) => {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return b.createdAt - a.createdAt;
    });
  }

  function getFilteredTransactions() {
    const month = el('filterMonth').value;
    const type = el('filterType').value;
    const category = el('filterCategory').value;
    const query = el('filterSearch').value.trim().toLowerCase();
    return sortedTransactions().filter((t) => {
      if (month !== 'all' && t.date.slice(0, 7) !== month) return false;
      if (type !== 'all' && t.type !== type) return false;
      if (category !== 'all' && t.category !== category) return false;
      if (query && !t.note.toLowerCase().includes(query) && !t.category.toLowerCase().includes(query)) return false;
      return true;
    });
  }

  function renderList() {
    const list = el('expenseList');
    const empty = el('emptyState');
    const items = getFilteredTransactions();
    const net = items.reduce((sum, t) => sum + (t.type === 'income' ? t.amount : -t.amount), 0);

    el('visibleCount').textContent = items.length + (items.length === 1 ? ' entry shown' : ' entries shown');
    el('totalFiltered').textContent = formatMoney(net);

    list.replaceChildren();
    if (items.length === 0) {
      empty.textContent = state.transactions.length === 0
        ? 'No entries yet. Tap the + button to record one.'
        : 'No entries match your filters.';
      empty.hidden = false;
      return;
    }
    empty.hidden = true;

    items.forEach((tx, index) => {
      const li = document.createElement('li');
      li.className = 'ledger-row ' + tx.type;

      const no = document.createElement('span');
      no.className = 'ledger-no';
      no.textContent = String(index + 1).padStart(2, '0');

      const date = document.createElement('span');
      date.className = 'ledger-date';
      date.textContent = compactDate(tx.date);
      date.title = formatDisplayDate(tx.date);

      const desc = document.createElement('div');
      desc.className = 'ledger-desc';
      const heading = document.createElement('span');
      heading.className = 'ledger-category';
      const badge = document.createElement('span');
      badge.className = 'tx-badge';
      badge.textContent = tx.type === 'income' ? 'Income' : 'Expense';
      heading.appendChild(badge);
      heading.appendChild(document.createTextNode(tx.category));
      desc.appendChild(heading);
      if (tx.note) {
        const note = document.createElement('span');
        note.className = 'ledger-note';
        note.textContent = tx.note;
        desc.appendChild(note);
      }

      const amount = document.createElement('span');
      amount.className = 'ledger-amount money';
      amount.textContent = formatMoney(tx.amount);

      const actions = document.createElement('div');
      actions.className = 'ledger-row-actions';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'row-action';
      editBtn.textContent = 'Edit';
      editBtn.dataset.action = 'edit';
      editBtn.dataset.id = tx.id;

      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'row-action delete';
      deleteBtn.textContent = 'Delete';
      deleteBtn.dataset.action = 'delete';
      deleteBtn.dataset.id = tx.id;

      actions.appendChild(editBtn);
      actions.appendChild(deleteBtn);

      li.appendChild(no);
      li.appendChild(date);
      li.appendChild(desc);
      li.appendChild(amount);
      li.appendChild(actions);
      list.appendChild(li);
    });
  }

  /* ---------- Rendering: categories ---------- */

  function renderCategoryChips(type) {
    const list = el(type === 'income' ? 'incomeCategoryList' : 'categoryList');
    list.replaceChildren();
    const counts = new Map();
    state.transactions.forEach((t) => {
      if (t.type === type) counts.set(t.category, (counts.get(t.category) || 0) + 1);
    });

    categoriesFor(type).slice().sort().forEach((name) => {
      const li = document.createElement('li');
      li.className = 'category-chip';
      const label = document.createElement('span');
      label.textContent = name;
      li.appendChild(label);
      const count = document.createElement('span');
      count.className = 'chip-count';
      count.textContent = '(' + (counts.get(name) || 0) + ')';
      li.appendChild(count);
      if (name !== 'Other') {
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'chip-remove';
        remove.textContent = '×';
        remove.title = 'Delete ' + name;
        remove.setAttribute('aria-label', 'Delete ' + name);
        remove.dataset.category = name;
        remove.dataset.kind = type;
        li.appendChild(remove);
      }
      list.appendChild(li);
    });
  }

  function renderAll() {
    renderFilterOptions();
    updateCategorySelect();
    renderDashboard();
    renderList();
    renderCategoryChips('expense');
    renderCategoryChips('income');
  }

  /* ---------- Transactions ---------- */

  function showFormError(message) {
    const box = el('formError');
    box.textContent = message || '';
    box.hidden = !message;
  }

  function handleFormSubmit(event) {
    event.preventDefault();
    const type = currentType();
    const amount = Number(el('amount').value);
    const date = el('date').value;
    const category = el('category').value;
    const note = el('note').value.trim().slice(0, 120);

    if (!Number.isFinite(amount) || amount <= 0) {
      showFormError('Enter an amount greater than ₹0.');
      el('amount').focus();
      return;
    }
    if (amount > 1000000000) {
      showFormError('That amount is too large. Please check it.');
      el('amount').focus();
      return;
    }
    if (!isValidDateString(date)) {
      showFormError('Choose a valid date.');
      el('date').focus();
      return;
    }
    if (!categoriesFor(type).includes(category)) {
      showFormError('Choose a valid category.');
      return;
    }

    const value = Math.round(amount * 100) / 100;
    if (state.editingId) {
      const existing = state.transactions.find((t) => t.id === state.editingId);
      if (existing) {
        existing.type = type;
        existing.amount = value;
        existing.category = category;
        existing.date = date;
        existing.note = note;
      }
      showToast('Transaction updated.');
    } else {
      state.transactions.push({
        id: uid(),
        type,
        amount: value,
        category,
        date,
        note,
        createdAt: Date.now()
      });
      showToast(type === 'income' ? 'Income recorded.' : 'Expense recorded.');
    }

    saveState();
    closeModal();
    renderAll();
  }

  function deleteTransaction(id) {
    const tx = state.transactions.find((t) => t.id === id);
    if (!tx) return;
    if (!window.confirm('Delete this ' + formatMoney(tx.amount) + ' ' + tx.type + ' entry?')) return;
    state.transactions = state.transactions.filter((t) => t.id !== id);
    saveState();
    renderAll();
    showToast('Entry deleted.');
  }

  /* ---------- Budget ---------- */

  function saveBudget() {
    const raw = el('budgetInput').value.trim();
    if (raw === '') {
      state.budget = 0;
      saveState();
      renderBudget();
      showToast('Monthly limit cleared.');
      return;
    }
    const value = Number(raw);
    if (!Number.isFinite(value) || value <= 0) {
      showToast('Enter a limit greater than ₹0.');
      return;
    }
    state.budget = Math.round(value * 100) / 100;
    saveState();
    renderBudget();
    showToast('Monthly limit saved.');
  }

  /* ---------- Categories ---------- */

  function addCategory(type, inputId, errorId) {
    const input = el(inputId);
    const error = el(errorId);
    const name = input.value.trim();
    error.hidden = true;

    if (!name) {
      error.textContent = 'Enter a category name.';
      error.hidden = false;
      return;
    }
    if (name.length > 24) {
      error.textContent = 'Keep names under 24 characters.';
      error.hidden = false;
      return;
    }
    if (categoriesFor(type).some((c) => c.toLowerCase() === name.toLowerCase())) {
      error.textContent = 'That category already exists.';
      error.hidden = false;
      return;
    }

    categoriesFor(type).push(name);
    input.value = '';
    saveState();
    renderAll();
    showToast('Category added: ' + name);
  }

  function removeCategory(type, name) {
    if (name === 'Other') return;
    const inUse = state.transactions.filter((t) => t.type === type && t.category === name).length;
    if (inUse > 0) {
      if (!window.confirm(inUse + ' entry(s) use "' + name + '". They will be moved to "Other". Continue?')) return;
      state.transactions.forEach((t) => {
        if (t.type === type && t.category === name) t.category = 'Other';
      });
    }
    const list = categoriesFor(type);
    const index = list.indexOf(name);
    if (index >= 0) list.splice(index, 1);
    saveState();
    renderAll();
    showToast('Category removed: ' + name);
  }

  /* ---------- Backup / Restore ---------- */

  function downloadBackup() {
    const payload = {
      app: 'expense-tracker',
      version: 2,
      exportedAt: new Date().toISOString(),
      transactions: state.transactions,
      expenseCategories: state.expenseCategories,
      incomeCategories: state.incomeCategories,
      budget: state.budget
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'expense-tracker-backup-' + todayLocal() + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Backup downloaded.');
  }

  async function restoreBackup(file) {
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const rawList = data && Array.isArray(data.transactions) ? data.transactions
        : data && Array.isArray(data.expenses) ? data.expenses : null;
      if (!rawList) throw new Error('Invalid backup file');

      const ok = window.confirm('Replace your current ledger, categories and limit with this backup?');
      if (!ok) return;

      const expenseCategories = cleanCategories(data.expenseCategories || data.categories, DEFAULT_EXPENSE_CATEGORIES);
      const incomeCategories = cleanCategories(data.incomeCategories, DEFAULT_INCOME_CATEGORIES);
      state.expenseCategories = expenseCategories;
      state.incomeCategories = incomeCategories;
      state.transactions = rawList.map(normalizeTransaction).filter(Boolean);
      state.budget = typeof data.budget === 'number' && Number.isFinite(data.budget) && data.budget > 0
        ? data.budget : 0;
      saveState();
      renderAll();
      showToast('Backup restored: ' + state.transactions.length +
        (state.transactions.length === 1 ? ' entry.' : ' entries.'));
    } catch (err) {
      console.warn('Restore failed:', err);
      showToast('That file is not a valid backup.');
    }
  }

  /* ---------- Accessible navigation ---------- */

  function setupNavigation() {
    const links = Array.from(document.querySelectorAll('.main-nav a[data-nav]'));
    const sections = links.map((a) => el(a.dataset.nav)).filter(Boolean);
    if (!('IntersectionObserver' in window) || sections.length === 0) return;

    const observer = new IntersectionObserver((entries) => {
      const visible = entries.filter((e) => e.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (!visible) return;
      links.forEach((a) => {
        if (a.dataset.nav === visible.target.id) a.setAttribute('aria-current', 'location');
        else a.removeAttribute('aria-current');
      });
    }, { rootMargin: '-25% 0px -60% 0px', threshold: [0, 0.25, 0.5] });

    sections.forEach((s) => observer.observe(s));
  }

  /* ---------- Wire up events ---------- */

  function bindEvents() {
    el('addBtn').addEventListener('click', () => openModal(null));
    el('closeModalBtn').addEventListener('click', closeModal);
    el('cancelEditBtn').addEventListener('click', closeModal);
    el('modalBackdrop').addEventListener('click', (event) => {
      if (event.target === el('modalBackdrop')) closeModal();
    });
    document.addEventListener('keydown', (event) => {
      if (el('modalBackdrop').hidden) return;
      if (event.key === 'Escape') closeModal();
      if (event.key === 'Tab') trapFocus(event);
    });

    document.querySelectorAll('input[name="txType"]').forEach((radio) => {
      radio.addEventListener('change', updateCategorySelect);
    });

    el('expenseForm').addEventListener('submit', handleFormSubmit);

    el('expenseList').addEventListener('click', (event) => {
      const btn = event.target.closest('button[data-action]');
      if (!btn) return;
      if (btn.dataset.action === 'edit') {
        const tx = state.transactions.find((t) => t.id === btn.dataset.id);
        if (tx) openModal(tx);
      }
      if (btn.dataset.action === 'delete') deleteTransaction(btn.dataset.id);
    });

    ['filterMonth', 'filterType', 'filterCategory', 'filterSearch'].forEach((id) => {
      el(id).addEventListener('input', renderList);
    });

    el('chartPeriod').addEventListener('change', renderDashboard);

    el('clearAllBtn').addEventListener('click', () => {
      if (state.transactions.length === 0) return;
      if (!window.confirm('Delete all ' + state.transactions.length + ' entries? This cannot be undone.')) return;
      state.transactions = [];
      saveState();
      renderAll();
      showToast('Ledger cleared.');
    });

    el('budgetSaveBtn').addEventListener('click', saveBudget);
    el('budgetInput').addEventListener('keydown', (event) => {
      if (event.key === 'Enter') { event.preventDefault(); saveBudget(); }
    });

    el('categoryForm').addEventListener('submit', (e) => {
      e.preventDefault();
      addCategory('expense', 'newCategory', 'categoryError');
    });
    el('incomeCategoryForm').addEventListener('submit', (e) => {
      e.preventDefault();
      addCategory('income', 'newIncomeCategory', 'incomeCategoryError');
    });

    document.querySelectorAll('.category-list').forEach((list) => {
      list.addEventListener('click', (event) => {
        const btn = event.target.closest('button[data-category]');
        if (btn) removeCategory(btn.dataset.kind, btn.dataset.category);
      });
    });

    el('themeToggle').addEventListener('click', () => {
      applyTheme(state.theme === 'dark' ? 'light' : 'dark');
      saveState();
    });

    el('backupBtn').addEventListener('click', downloadBackup);
    el('restoreBtn').addEventListener('click', () => el('restoreFile').click());
    el('restoreFile').addEventListener('change', (event) => {
      const file = event.target.files && event.target.files[0];
      restoreBackup(file);
      event.target.value = '';
    });
  }

  /* ---------- PWA service worker ---------- */

  function registerServiceWorker() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      navigator.serviceWorker.register('sw.js').catch((err) => {
        console.warn('Service worker registration skipped:', err);
      });
    }
  }

  /* ---------- Start ---------- */

  loadState();
  initTheme();
  el('date').value = todayLocal();
  bindEvents();
  resetForm();
  renderAll();
  setupNavigation();
  registerServiceWorker();
})();
