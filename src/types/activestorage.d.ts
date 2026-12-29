/**
 * Minimal ambient types for @rails/activestorage (the npm package ships no
 * declarations). Only the API the SPA uses is declared. The delegate hooks are
 * optional — the client tolerates a partial delegate (it checks `typeof`).
 */
declare module "@rails/activestorage" {
  export interface DirectUploadDelegate {
    /** Fired before the blob-registration POST — the hook for auth headers. */
    directUploadWillCreateBlobWithXHR?(xhr: XMLHttpRequest): void;
    /** Fired before the presigned storage PUT — the hook for upload progress. */
    directUploadWillStoreFileWithXHR?(xhr: XMLHttpRequest): void;
  }

  /**
   * Blob attributes echoed by the registration endpoint; the signed_id is what
   * the API accepts in place of a file attachment.
   */
  export interface DirectUploadBlob {
    signed_id: string;
    filename?: string;
    content_type?: string;
    byte_size?: number;
  }

  export class DirectUpload {
    constructor(
      file: File,
      url: string,
      delegate: DirectUploadDelegate | null,
      customHeaders?: Record<string, string>,
    );
    /**
     * Registers the blob, PUTs the bytes to the storage service, then calls
     * back with the blob attributes. `error` is a string from the client
     * library (e.g. `Error storing "clip.mp4". Status: 401`).
     */
    create(callback: (error: string | null, blob?: DirectUploadBlob) => void): void;
  }
}