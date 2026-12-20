import assert from 'node:assert/strict';
import test from 'node:test';
import { setupDom } from '../test/dom';
import TextContextMenu from './TextContextMenu';
import { copyOf } from '../i18n';

const { mount, act, dom } = await setupDom();
const copy = copyOf('en');

function menu() {
  return document.querySelector('.text-context-menu');
}

function items() {
  return Array.from(document.querySelectorAll<HTMLButtonElement>('.text-context-menu-item'));
}

function item(label: string) {
  return items().find((node) => node.textContent === label)!;
}

function contextMenu(target: HTMLElement) {
  return act(async () => {
    target.dispatchEvent(new dom.window.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 }));
  });
}

function keyDown(target: HTMLElement, key: string) {
  return act(async () => {
    target.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  });
}

async function render(input: HTMLInputElement) {
  document.body.appendChild(input);
  const view = await mount(<TextContextMenu copy={copy} />);
  await contextMenu(input);
  return view;
}

function textInput(value = '') {
  const input = document.createElement('input');
  input.value = value;
  return input;
}

test('a field that is not editable gets no menu', async () => {
  const view = await mount(<TextContextMenu copy={copy} />);
  const div = document.createElement('div');
  document.body.appendChild(div);
  await contextMenu(div);
  assert.equal(menu(), null);
  await view.unmount();
  div.remove();
});

test('a read-only field gets no menu', async () => {
  const input = textInput('hello');
  input.readOnly = true;
  const view = await render(input);
  assert.equal(menu(), null);
  await view.unmount();
  input.remove();
});

test('the menu offers the seven commands and disables the ones that do not apply', async () => {
  const input = textInput('');
  const view = await render(input);
  assert.notEqual(menu(), null);
  assert.deepEqual(items().map((node) => node.textContent), [
    copy.contextUndo,
    copy.contextRedo,
    copy.contextCut,
    copy.contextCopy,
    copy.contextPaste,
    copy.contextSelectAll,
    copy.contextDelete,
  ]);
  assert.equal(item(copy.contextUndo).disabled, true);
  assert.equal(item(copy.contextRedo).disabled, true);
  assert.equal(item(copy.contextCut).disabled, true);
  assert.equal(item(copy.contextCopy).disabled, true);
  assert.equal(item(copy.contextPaste).disabled, false);
  assert.equal(item(copy.contextSelectAll).disabled, true);
  assert.equal(item(copy.contextDelete).disabled, true);
  await view.unmount();
  input.remove();
});

test('a selection enables cut, copy and delete', async () => {
  const input = textInput('hello');
  input.focus();
  input.setSelectionRange(1, 3);
  const view = await render(input);
  assert.equal(item(copy.contextCut).disabled, false);
  assert.equal(item(copy.contextCopy).disabled, false);
  assert.equal(item(copy.contextDelete).disabled, false);
  assert.equal(item(copy.contextSelectAll).disabled, false);
  await view.unmount();
  input.remove();
});

test('Escape closes the menu and gives the focus back to the field', async () => {
  const input = textInput('hello');
  const view = await render(input);
  await keyDown(menu() as HTMLElement, 'Escape');
  assert.equal(menu(), null);  assert.equal(document.activeElement, input);
  await view.unmount();
  input.remove();
});

test('Shift+F10 and the ContextMenu key open the menu on the focused field', async () => {
  for (const [key, init] of [
    ['F10', { shiftKey: true }],
    ['ContextMenu', {}],
  ] as const) {
    const input = textInput('hello');
    document.body.appendChild(input);
    input.focus();
    const view = await mount(<TextContextMenu copy={copy} />);
    const event = new dom.window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
    await act(async () => {
      input.dispatchEvent(event);
    });
    assert.equal(event.defaultPrevented, true, `${key} should open the field menu`);
    assert.notEqual(menu(), null, `${key} should render the menu`);
    assert.equal(document.activeElement, item(copy.contextPaste), `${key} should focus the first enabled command`);
    await view.unmount();
    input.remove();
  }
});

test('a press outside closes the menu', async () => {
  const input = textInput('hello');
  const view = await render(input);
  await act(async () => {
    document.body.dispatchEvent(new dom.window.MouseEvent('mousedown', { bubbles: true }));
  });
  assert.equal(menu(), null);
  await view.unmount();
  input.remove();
});

test('the arrow moves the focus between the enabled commands', async () => {
  const input = textInput('hello');
  input.focus();
  input.setSelectionRange(1, 3);
  const view = await render(input);
  assert.equal(document.activeElement?.textContent, copy.contextCut);
  await keyDown(menu() as HTMLElement, 'ArrowDown');
  assert.equal(document.activeElement?.textContent, copy.contextCopy);
  await keyDown(menu() as HTMLElement, 'End');
  assert.equal(document.activeElement?.textContent, copy.contextDelete);
  await view.unmount();
  input.remove();
});

test('paste writes the clipboard text into a date field', async () => {
  Object.defineProperty(dom.window.navigator, 'clipboard', {
    value: { readText: async () => '2024-01-02' },
    configurable: true,
  });
  const input = document.createElement('input');
  input.type = 'date';
  const view = await render(input);
  await act(async () => {
    item(copy.contextPaste).click();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  assert.equal(input.value, '2024-01-02');
  await view.unmount();
  input.remove();
  Object.defineProperty(dom.window.navigator, 'clipboard', { value: undefined, configurable: true });
});

test('the owner is told when the menu opens and closes', async () => {
  const states: boolean[] = [];
  const record = (open: boolean) => states.push(open);
  const input = textInput('hello');
  document.body.appendChild(input);
  const view = await mount(<TextContextMenu copy={copy} onOpenChange={record} />);
  await contextMenu(input);
  assert.equal(states.at(-1), true);
  await keyDown(menu() as HTMLElement, 'Escape');
  assert.equal(states.at(-1), false);
  await view.unmount();
  input.remove();
});

async function run(label: string) {
  await act(async () => {
    item(label).click();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

test('delete removes the selected text from the field', async () => {
  const input = textInput('hello world');
  input.focus();
  input.setSelectionRange(6, 11);
  const view = await render(input);
  await run(copy.contextDelete);
  assert.equal(input.value, 'hello ');
  await view.unmount();
  input.remove();
});

test('paste inserts the clipboard text at the selection', async () => {
  Object.defineProperty(dom.window.navigator, 'clipboard', {
    value: { readText: async () => 'there' },
    configurable: true,
  });
  const input = textInput('hello world');
  input.focus();
  input.setSelectionRange(6, 11);
  const view = await render(input);
  await run(copy.contextPaste);
  assert.equal(input.value, 'hello there');
  await view.unmount();
  input.remove();
  Object.defineProperty(dom.window.navigator, 'clipboard', { value: undefined, configurable: true });
});

test('select all selects the whole field', async () => {
  const input = textInput('hello');
  input.focus();
  input.setSelectionRange(1, 2);
  const view = await render(input);
  await run(copy.contextSelectAll);
  assert.equal(input.selectionStart, 0);
  assert.equal(input.selectionEnd, 5);
  await view.unmount();
  input.remove();
});

test('the menu acts on the field that opened it', async () => {
  const first = textInput('first');
  const second = textInput('second');
  document.body.appendChild(first);
  document.body.appendChild(second);
  first.focus();
  first.setSelectionRange(0, 5);
  const view = await mount(<TextContextMenu copy={copy} />);
  await contextMenu(first);
  second.focus();
  await run(copy.contextDelete);
  assert.equal(first.value, '');
  assert.equal(second.value, 'second');
  await view.unmount();
  first.remove();
  second.remove();
});

// jsdom does not implement execCommand, so the tests install a controlled
// stub of the browser API and remove it afterwards.
function stubExecCommand(exec: (command: string) => boolean) {
  const commands: string[] = [];
  document.execCommand = ((command: string) => {
    commands.push(command);
    return exec(command);
  }) as typeof document.execCommand;
  return {
    commands,
    restore: () => {
      delete (document as unknown as Record<string, unknown>).execCommand;
    },
  };
}

test('copy falls back to the clipboard when the command is refused', async () => {
  const written: string[] = [];
  Object.defineProperty(dom.window.navigator, 'clipboard', {
    value: { writeText: async (text: string) => { written.push(text); } },
    configurable: true,
  });
  const exec = stubExecCommand(() => false);
  const input = textInput('hello world');
  input.focus();
  input.setSelectionRange(6, 11);
  const view = await render(input);
  await run(copy.contextCopy);
  assert.deepEqual(exec.commands, ['copy']);
  assert.deepEqual(written, ['world']);
  await view.unmount();
  input.remove();
  exec.restore();
  Object.defineProperty(dom.window.navigator, 'clipboard', { value: undefined, configurable: true });
});

test('cut removes the selection once the command accepts it', async () => {
  const exec = stubExecCommand(() => true);
  const input = textInput('hello world');
  input.focus();
  input.setSelectionRange(6, 11);
  const view = await render(input);
  await run(copy.contextCut);
  assert.deepEqual(exec.commands, ['cut']);
  assert.equal(input.value, 'hello ');
  await view.unmount();
  input.remove();
  exec.restore();
});

test('cut copies first when the command is refused, then removes the text', async () => {
  const written: string[] = [];
  Object.defineProperty(dom.window.navigator, 'clipboard', {
    value: { writeText: async (text: string) => { written.push(text); } },
    configurable: true,
  });
  const exec = stubExecCommand(() => false);
  const input = textInput('hello world');
  input.focus();
  input.setSelectionRange(6, 11);
  const view = await render(input);
  await run(copy.contextCut);
  assert.deepEqual(written, ['world']);
  assert.equal(input.value, 'hello ');
  await view.unmount();
  input.remove();
  exec.restore();
  Object.defineProperty(dom.window.navigator, 'clipboard', { value: undefined, configurable: true });
});
