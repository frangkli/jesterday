/** Puts the keyboard behind the last letter, to go on from there. */
export function focusAtEnd(field: HTMLTextAreaElement | null | undefined) {
  field?.focus();
  field?.setSelectionRange(field.value.length, field.value.length);
}
