'use strict';

const API = 'api';

const nav = document.getElementById('actions');
const form = document.getElementById('plot-form');
const groupsElement = document.getElementById('groups');
const submitButton = form.querySelector('button[type=submit]');
const statusElement = document.getElementById('status');
const plot = document.getElementById('plot');

/** Values entered so far, kept so that they carry over from one plot type to another */
const values = {};

let currentAction = null;

/** Creates an element with the given properties and children */
function element(tag, properties = {}, ...children) {
  const result = Object.assign(document.createElement(tag), properties);
  result.append(...children);
  return result;
}

/** Translates a parameter's type and range into attributes for a number input */
function inputLimits({ type, range }) {
  const step = type === 'uint' ? 1 : 0.01;

  switch (range) {
    case 'positive-big': return { step: 10, min: 10 };
    case 'positive': return { step, min: step };
    case 'non-negative': return { step, min: 0 };
    case 'circle': return { step, min: 0, max: 1 };
    default: return { step };
  }
}

/** Creates a labelled input for one parameter */
function parameterField(parameter) {
  const { name, label, description, defaultValue } = parameter;

  const input = element('input', {
    type: 'number',
    name,
    required: true,
    value: values[name] ?? defaultValue ?? '',
    ...inputLimits(parameter),
  });

  return element('label', { title: description }, element('span', { textContent: label }), input);
}

/** Creates a collapsible group of inputs */
function parameterGroup([name, parameters]) {
  return element('details', { open: true },
    element('summary', { textContent: name }),
    ...parameters.map(parameterField));
}

/** Displays the input fields for the selected plot type */
function selectAction(name, action, button) {
  currentAction = name;

  for (const other of nav.children) {
    other.setAttribute('aria-pressed', other === button);
  }

  groupsElement.replaceChildren(
    ...Object.entries(action.groups)
      .filter(([, parameters]) => parameters.length > 0)
      .map(parameterGroup));
  form.hidden = false;
}

/** Throws an error with the message from the service if a request was unsuccessful */
async function checkResponse(response) {
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || `Request failed with status ${response.status}`);
  }
  return response;
}

/** Requests a plot and displays the resulting image or error message */
async function showPlot() {
  submitButton.disabled = true;
  statusElement.textContent = 'Plotting…';

  try {
    const response = await checkResponse(await fetch(`${API}/${currentAction}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.fromEntries(new FormData(form))),
    }));
    const image = await response.blob();

    URL.revokeObjectURL(plot.src);
    plot.src = URL.createObjectURL(image);
    plot.alt = 'Generated plot';
    plot.hidden = false;
    statusElement.textContent = '';
  } catch (error) {
    plot.hidden = true;
    statusElement.textContent = error.message;
  } finally {
    submitButton.disabled = false;
  }
}

/** Retrieves the available plot types and creates a button for each */
async function loadActions() {
  try {
    const response = await checkResponse(await fetch(API));

    for (const [name, action] of Object.entries(await response.json())) {
      const button = element('button', {
        type: 'button',
        title: action.description,
        textContent: action.label,
      });
      button.addEventListener('click', () => selectAction(name, action, button));
      nav.append(button);
    }
  } catch (error) {
    statusElement.textContent = `Could not load the plot types: ${error.message}`;
  }
}

form.addEventListener('input', ({ target }) => { values[target.name] = target.value; });

// Expand a collapsed group if it contains an invalid field, so that the browser can point to it
form.addEventListener('invalid', ({ target }) => { target.closest('details').open = true; }, true);

form.addEventListener('submit', (event) => {
  event.preventDefault();
  showPlot();
});

loadActions();
