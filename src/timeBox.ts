import { punctuateTypedTime } from "./maker";

/**
 * Fills in ":" and "." as a time is typed into a box, but only while typing
 * at the end, so deleting with Backspace still works. Call it from the box's
 * input event; returns whether the box's text was changed.
 */
export function punctuateAsTyped(input: HTMLInputElement, event: Event) {
  const typingAtEnd =
    event instanceof InputEvent &&
    event.inputType === "insertText" &&
    input.selectionStart === input.value.length;
  if (!typingAtEnd) {
    return false;
  }
  const punctuated = punctuateTypedTime(input.value);
  if (punctuated === input.value) {
    return false;
  }
  input.value = punctuated;
  return true;
}
