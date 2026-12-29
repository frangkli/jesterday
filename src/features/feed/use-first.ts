import { useState } from "react";

/**
 * What it was when it was first there. A menu keeps its words until it has gone, also when what was
 * chosen in it has already changed them.
 */
export function useFirst<Value>(value: Value) {
  const [first, setFirst] = useState(value);
  if (first !== undefined || value === undefined) return first;
  setFirst(value);
  return value;
}
