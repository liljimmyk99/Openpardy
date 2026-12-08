declare module 'heic-decode' {
  interface DecodedHeic {
    readonly width: number
    readonly height: number
    /** RGBA, 4 bytes per pixel. */
    readonly data: Uint8ClampedArray
  }
  function decode(input: { readonly buffer: Uint8Array }): Promise<DecodedHeic>
  export default decode
}
