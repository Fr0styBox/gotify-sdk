// Runtime globals the library uses. Only for compiling src with lib ES2022 and no DOM or Node types;
// this file is not emitted, and nothing exported refers to these.
declare class TextEncoder {
  encode(input?: string): Uint8Array;
}
declare class TextDecoder {
  decode(input?: Uint8Array | ArrayBuffer): string;
}
declare function setTimeout(cb: () => void, ms?: number): unknown;
declare function clearTimeout(id: unknown): void;
