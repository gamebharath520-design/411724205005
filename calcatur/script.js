/* ==========================================================================
   STATE MANAGEMENT & GLOBAL VARIABLES
   ========================================================================== */

let currentInput = '0';      // The active number/expression being typed
let formulaDisplay = '';     // The upper preview formula
let isResultDisplayed = false; // Flag to check if '=' was just pressed
let history = [];            // List of { formula, result }

// Cache DOM elements
const appContainer = document.getElementById('app-container');
const displayInput = document.getElementById('display-input');
const displayFormula = document.getElementById('display-formula');
const historyList = document.getElementById('history-list');
const historyDrawer = document.getElementById('history-drawer');

// Load historical state and theme preferences on start
document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  initHistory();
  setupEventListeners();
  updateDisplay();
});

/* ==========================================================================
   THEME SWITCHING & PERSISTENCE
   ========================================================================== */

function initTheme() {
  const savedTheme = localStorage.getItem('aura-calc-theme') || 'dark';
  document.documentElement.setAttribute('data-theme', savedTheme);
}

function toggleTheme() {
  const currentTheme = document.documentElement.getAttribute('data-theme');
  const newTheme = currentTheme === 'light' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', newTheme);
  localStorage.setItem('aura-calc-theme', newTheme);
}

/* ==========================================================================
   KEYPAD CLICK EVENT ROUTING
   ========================================================================== */

function setupEventListeners() {
  // Listen for clicks on the keypad container
  document.querySelector('.keypad-container').addEventListener('click', (e) => {
    const target = e.target.closest('button');
    if (!target) return;
    
    handleButtonPress(target);
  });

  // Setup physical keyboard listeners
  document.addEventListener('keydown', handleKeyboardInput);
}

function handleButtonPress(button) {
  const numVal = button.getAttribute('data-val');
  const actionVal = button.getAttribute('data-action');

  if (numVal !== null && numVal !== undefined) {
    if (numVal === 'negate') {
      negateValue();
    } else {
      appendNumber(numVal);
    }
  } else if (actionVal !== null) {
    handleAction(actionVal);
  }
}

/* ==========================================================================
   STANDARD LOGIC (Digits, Decimals, Basic Operators)
   ========================================================================== */

function appendNumber(num) {
  const isOperator = ['+', '-', '*', '/', '%'].includes(num);

  if (isResultDisplayed) {
    if (isOperator) {
      // Continue calculating with the current result as base
      currentInput += num;
    } else {
      // If user clicks a digit after evaluation, reset current input
      currentInput = num === '.' ? '0.' : num;
    }
    isResultDisplayed = false;
  } else {
    if (currentInput === '0' && num !== '.') {
      if (isOperator) {
        currentInput = '0' + num;
      } else {
        currentInput = num;
      }
    } else {
      // Prevent double decimals in a single number token
      if (num === '.') {
        const tokens = currentInput.split(/[\+\-\*\/%]/);
        const lastToken = tokens[tokens.length - 1];
        if (lastToken.includes('.')) return;
      }
      currentInput += num;
    }
  }
  updateDisplay();
}

function negateValue() {
  if (currentInput === '0' || currentInput === 'Error' || currentInput === 'Infinity') return;
  
  if (isResultDisplayed) {
    isResultDisplayed = false;
  }

  // Regex to find the last number token in the expression
  const regex = /(-?\d+\.?\d*)$/;
  const match = currentInput.match(regex);
  
  if (match) {
    const lastNum = match[1];
    const index = currentInput.lastIndexOf(lastNum);
    let negatedNum = '';
    
    if (lastNum.startsWith('-')) {
      negatedNum = lastNum.substring(1);
    } else {
      negatedNum = `(-${lastNum})`;
    }
    
    currentInput = currentInput.substring(0, index) + negatedNum;
  } else {
    if (currentInput.startsWith('-(') && currentInput.endsWith(')')) {
      currentInput = currentInput.slice(2, -1);
    } else {
      currentInput = `-(${currentInput})`;
    }
  }
  updateDisplay();
}

function handleAction(action) {
  switch (action) {
    case 'all-clear':
      currentInput = '0';
      formulaDisplay = '';
      isResultDisplayed = false;
      break;
    case 'backspace':
      if (isResultDisplayed) {
        formulaDisplay = '';
        isResultDisplayed = false;
      } else {
        if (currentInput.length > 1) {
          currentInput = currentInput.slice(0, -1);
        } else {
          currentInput = '0';
        }
      }
      break;
    case 'evaluate':
      evaluateExpression();
      break;
  }
  updateDisplay();
}

/* ==========================================================================
   SAFE MATHEMATICAL EXPRESSION EVALUATOR
   ========================================================================== */

function evaluateExpression() {
  if (currentInput === 'Error' || currentInput === 'Infinity') return;
  
  let expression = currentInput;
  formulaDisplay = currentInput + ' =';

  // Auto-close open parentheses from negate wrapping
  const openCount = (expression.match(/\(/g) || []).length;
  const closeCount = (expression.match(/\)/g) || []).length;
  if (openCount > closeCount) {
    expression += ')'.repeat(openCount - closeCount);
  }

  formulaDisplay = currentInput + (openCount > closeCount ? ')'.repeat(openCount - closeCount) : '') + ' =';

  try {
    let formattedExpr = expression;

    // Convert display operators to javascript code operators
    formattedExpr = formattedExpr.replace(/×/g, '*').replace(/÷/g, '/');

    // Ensure expression only contains allowed standard tokens (Sanitization for security)
    const allowedRegex = /[0-9+\-*/().%\s]/g;
    const validationString = formattedExpr.replace(allowedRegex, '');
    
    if (validationString.trim().length > 0) {
      throw new Error('Illegal Expression');
    }

    // Evaluate mathematical expression safely using Function constructor
    let result = new Function(`return (${formattedExpr})`)();

    // Handle float precision issues (e.g., 0.1 + 0.2 = 0.3000000000004)
    if (typeof result === 'number' && !isNaN(result)) {
      if (!Number.isInteger(result)) {
        // Limit decimals to 10 positions
        result = parseFloat(result.toFixed(10));
      }
      currentInput = result.toString();
      
      // Save valid calculations to history
      saveToHistory(expression, currentInput);
    } else {
      currentInput = 'Error';
    }

  } catch (error) {
    console.error('Calculation Error:', error);
    currentInput = 'Error';
  }

  isResultDisplayed = true;
  updateDisplay();
}

/* ==========================================================================
   DISPLAY RENDER & RESPONSIVE FONT SCALING
   ========================================================================== */

function updateDisplay() {
  let rawText = currentInput;
  let formattedInput = rawText
    .replace(/\*/g, ' × ')
    .replace(/\//g, ' ÷ ')
    .replace(/\+/g, ' + ')
    .replace(/\-/g, ' − ')
    .replace(/e\+/g, 'e+');

  displayInput.innerText = formattedInput;
  
  let formattedFormula = formulaDisplay
    .replace(/\*/g, ' × ')
    .replace(/\//g, ' ÷ ')
    .replace(/\+/g, ' + ')
    .replace(/\-/g, ' − ');
    
  displayFormula.innerText = formattedFormula;

  adjustDisplayFontSize();
}

function adjustDisplayFontSize() {
  const length = displayInput.innerText.length;
  if (length > 20) {
    displayInput.style.fontSize = '1.5rem';
  } else if (length > 14) {
    displayInput.style.fontSize = '2.0rem';
  } else if (length > 8) {
    displayInput.style.fontSize = '2.4rem';
  } else {
    displayInput.style.fontSize = '2.8rem';
  }
}

/* ==========================================================================
   KEYBOARD SUPPORT
   ========================================================================== */

function handleKeyboardInput(e) {
  if (e.key === ' ' && e.target === document.body) {
    e.preventDefault();
  }

  const key = e.key;

  // Numbers and decimal
  if (/[0-9.]/.test(key)) {
    appendNumber(key);
  }
  // Operators
  else if (key === '+') {
    appendNumber('+');
  } else if (key === '-') {
    appendNumber('-');
  } else if (key === '*') {
    appendNumber('*');
  } else if (key === '/') {
    appendNumber('/');
  } else if (key === '%') {
    appendNumber('%');
  }
  // Evaluation (Enter or Equals)
  else if (key === 'Enter' || key === '=') {
    e.preventDefault();
    evaluateExpression();
  }
  // Deletions
  else if (key === 'Backspace') {
    handleAction('backspace');
  } else if (key === 'Escape') {
    handleAction('all-clear');
  }
}

/* ==========================================================================
   PERSISTENT HISTORY LOG DRAWER
   ========================================================================== */

function initHistory() {
  const savedHistory = localStorage.getItem('aura-calc-history');
  if (savedHistory) {
    history = JSON.parse(savedHistory);
  }
  renderHistory();
}

function saveToHistory(formula, result) {
  if (history.length > 0 && history[0].formula === formula) return;

  history.unshift({ formula, result });
  
  if (history.length > 30) {
    history.pop();
  }

  localStorage.setItem('aura-calc-history', JSON.stringify(history));
  renderHistory();
}

function renderHistory() {
  if (history.length === 0) {
    historyList.innerHTML = `
      <div class="history-empty">
        <i class="fa-solid fa-calculator" style="font-size: 2rem; margin-bottom: 8px; opacity: 0.5;"></i>
        <span>No calculations yet</span>
      </div>
    `;
    return;
  }

  historyList.innerHTML = '';
  history.forEach((item) => {
    const historyItem = document.createElement('div');
    historyItem.className = 'history-item';
    historyItem.setAttribute('role', 'button');
    historyItem.setAttribute('tabindex', '0');
    historyItem.innerHTML = `
      <div class="history-item-formula">${item.formula.replace(/\*/g, ' × ').replace(/\//g, ' ÷ ')}</div>
      <div class="history-item-result">${item.result}</div>
    `;

    historyItem.addEventListener('click', () => {
      currentInput = item.result;
      formulaDisplay = item.formula + ' =';
      isResultDisplayed = true;
      updateDisplay();
      toggleHistoryDrawer(false);
    });

    historyList.appendChild(historyItem);
  });
}

function clearHistory() {
  history = [];
  localStorage.removeItem('aura-calc-history');
  renderHistory();
}

function toggleHistoryDrawer(show) {
  if (show) {
    historyDrawer.classList.add('open');
  } else {
    historyDrawer.classList.remove('open');
  }
}
