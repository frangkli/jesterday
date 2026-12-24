type Class = string | false | null | undefined;

export function cn(...classes: Class[]) {
  return classes.filter(Boolean).join(" ");
}
