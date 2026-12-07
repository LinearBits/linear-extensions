/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Menu, MenuItem, MenuRadio, MenuToggle } from './Menu';

afterEach(cleanup);

function renderMenu() {
  return render(
    <>
      <Menu icon={Plus} label="Add panel">
        <MenuItem>First</MenuItem>
        <MenuItem disabled>Skipped</MenuItem>
        <MenuItem>Last</MenuItem>
      </Menu>
      <input aria-label="Elsewhere" />
    </>,
  );
}

describe('Menu', () => {
  it('moves focus into the menu and walks enabled items with the arrow keys', async () => {
    renderMenu();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Add panel' }));
    });
    const menu = screen.getByRole('menu', { name: 'Add panel' });
    expect(document.activeElement?.textContent).toBe('First');
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(document.activeElement?.textContent).toBe('Last');
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(document.activeElement?.textContent).toBe('First');
    fireEvent.keyDown(menu, { key: 'End' });
    expect(document.activeElement?.textContent).toBe('Last');
  });

  it('returns focus to the trigger on Escape but not when focus moved elsewhere', async () => {
    renderMenu();
    const trigger = screen.getByRole('button', { name: 'Add panel' });
    await act(async () => fireEvent.click(trigger));
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(trigger.hasAttribute('aria-pressed')).toBe(false);
    await act(async () => fireEvent.keyDown(document, { key: 'Escape' }));
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(trigger);

    await act(async () => fireEvent.click(trigger));
    const elsewhere = screen.getByRole('textbox', { name: 'Elsewhere' });
    // Even if mousedown fires before the browser moves focus out of the menu,
    // dismissing via outside pointer click must not pull focus back to the trigger.
    await act(async () => {
      fireEvent.mouseDown(elsewhere);
    });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).not.toBe(trigger);
  });

  it('closes on enabled item click but stays open when clicking a disabled item', async () => {
    renderMenu();
    const trigger = screen.getByRole('button', { name: 'Add panel' });
    await act(async () => fireEvent.click(trigger));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Skipped' }));
    expect(screen.getByRole('menu')).toBeTruthy();

    fireEvent.click(screen.getByRole('menuitem', { name: 'First' }));
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('flips a toggle in place and keeps it in the arrow-key order', async () => {
    function Toggles() {
      const [on, setOn] = useState(false);
      return (
        <Menu icon={Plus} label="View options">
          <MenuItem>Reset</MenuItem>
          <MenuToggle checked={on} onChange={setOn}>
            Show tags
          </MenuToggle>
        </Menu>
      );
    }
    render(<Toggles />);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'View options' })));
    const menu = screen.getByRole('menu', { name: 'View options' });
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    const toggle = screen.getByRole('menuitemcheckbox', { name: 'Show tags' });
    expect(document.activeElement).toBe(toggle);
    expect(toggle.getAttribute('aria-checked')).toBe('false');

    fireEvent.click(toggle);
    expect(screen.getByRole('menu')).toBeTruthy();
    expect(toggle.getAttribute('aria-checked')).toBe('true');
  });

  it('picks one exclusive choice in place and keeps radios in the arrow-key order', async () => {
    function Density() {
      const [value, setValue] = useState('comfortable');
      return (
        <Menu icon={Plus} label="Layout">
          {['compact', 'comfortable'].map((option) => (
            <MenuRadio key={option} checked={value === option} onSelect={() => setValue(option)}>
              {option}
            </MenuRadio>
          ))}
        </Menu>
      );
    }
    render(<Density />);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Layout' })));
    const compact = screen.getByRole('menuitemradio', { name: 'compact' });
    expect(document.activeElement).toBe(compact);
    expect(compact.getAttribute('aria-checked')).toBe('false');

    fireEvent.click(compact);
    expect(screen.getByRole('menu')).toBeTruthy();
    expect(compact.getAttribute('aria-checked')).toBe('true');
    expect(
      screen.getByRole('menuitemradio', { name: 'comfortable' }).getAttribute('aria-checked'),
    ).toBe('false');
  });
});
