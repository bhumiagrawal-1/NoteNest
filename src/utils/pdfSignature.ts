export interface PdfSignatureValidationResult {
  valid: boolean;
  hexSignature: string;
  detectedType: string;
  errorMessage?: string;
}

function readFirstBytesWithFileReader(file: File, byteCount = 8): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) {
        resolve(new Uint8Array(reader.result));
      } else {
        reject(new Error('Unable to read file bytes as ArrayBuffer.'));
      }
    };
    reader.onerror = () => {
      reject(reader.error || new Error('FileReader failed to read the selected file.'));
    };
    reader.readAsArrayBuffer(file.slice(0, byteCount));
  });
}

function formatHex(bytes: Uint8Array, count = 4): string {
  return Array.from(bytes.slice(0, count))
    .map((b) => b.toString(16).toUpperCase().padStart(2, '0'))
    .join(' ');
}

/**
 * Validates that the selected file begins with the exact PDF magic signature:
 * hexadecimal bytes 25 50 44 46 (%PDF).
 * Rejects renamed executables (including Windows MZ 4D 5A, ELF 7F 45 4C 46, Mach-O, ZIP/PK)
 * and unreadable or empty files regardless of filename extension or browser MIME type.
 */
export async function validatePdfFileSignature(file: File): Promise<PdfSignatureValidationResult> {
  if (!file || file.size === 0) {
    return {
      valid: false,
      hexSignature: '',
      detectedType: 'Empty or missing file',
      errorMessage:
        'Security Alert: The selected file is empty or unreadable (0 bytes). Only valid PDF documents (%PDF / 25 50 44 46) are accepted.',
    };
  }

  let bytes: Uint8Array;
  try {
    bytes = await readFirstBytesWithFileReader(file, 8);
  } catch {
    return {
      valid: false,
      hexSignature: '',
      detectedType: 'Unreadable file',
      errorMessage:
        'Security Alert: Unable to read the file header bytes. Please select a readable PDF document.',
    };
  }

  if (bytes.length < 4) {
    return {
      valid: false,
      hexSignature: formatHex(bytes, bytes.length),
      detectedType: 'Truncated file',
      errorMessage:
        'Security Alert: File is smaller than 4 bytes and cannot contain a valid %PDF signature (25 50 44 46).',
    };
  }

  const hex = formatHex(bytes, 4);

  // Authentic PDF header: 0x25 0x50 0x44 0x46 (%PDF)
  const isPdfMagic =
    bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;

  if (isPdfMagic) {
    // Also verify .pdf extension if present or warn on suspicious double extensions like .exe.pdf
    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith('.pdf')) {
      return {
        valid: false,
        hexSignature: hex,
        detectedType: 'PDF header without .pdf extension',
        errorMessage: `Security Alert: File "${file.name}" has a %PDF header (${hex}) but must use a .pdf file extension.`,
      };
    }
    return {
      valid: true,
      hexSignature: hex,
      detectedType: 'Valid PDF (%PDF)',
    };
  }

  // Windows PE / DOS Executable: 0x4D 0x5A (MZ)
  if (bytes[0] === 0x4d && bytes[1] === 0x5a) {
    return {
      valid: false,
      hexSignature: hex,
      detectedType: 'Windows Executable (MZ)',
      errorMessage: `Security Alert: Rejected "${file.name}". Detected Windows executable signature MZ (4D 5A, header bytes ${hex}) disguised as a PDF. Expected PDF signature %PDF (25 50 44 46).`,
    };
  }

  // Linux / Unix ELF Executable: 0x7F 0x45 0x4C 0x46 (\x7FELF)
  if (bytes[0] === 0x7f && bytes[1] === 0x45 && bytes[2] === 0x4c && bytes[3] === 0x46) {
    return {
      valid: false,
      hexSignature: hex,
      detectedType: 'ELF Executable',
      errorMessage: `Security Alert: Rejected "${file.name}". Detected ELF binary executable signature (${hex}) instead of a valid PDF (%PDF / 25 50 44 46).`,
    };
  }

  // Mach-O / Java Class: CAFEBABE / FEEDFACE / CFFA ED FE
  if (
    (bytes[0] === 0xca && bytes[1] === 0xfe && bytes[2] === 0xba && bytes[3] === 0xbe) ||
    (bytes[0] === 0xcf && bytes[1] === 0xfa && bytes[2] === 0xed && bytes[3] === 0xfe) ||
    (bytes[0] === 0xfe && bytes[1] === 0xed && bytes[2] === 0xfa && bytes[3] === 0xce)
  ) {
    return {
      valid: false,
      hexSignature: hex,
      detectedType: 'Mach-O / Binary Executable',
      errorMessage: `Security Alert: Rejected "${file.name}". Detected binary executable signature (${hex}) instead of %PDF (25 50 44 46).`,
    };
  }

  // ZIP / Office / JAR archive: 0x50 0x4B 0x03 0x04 (PK)
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    return {
      valid: false,
      hexSignature: hex,
      detectedType: 'ZIP / Archive / Office Document (PK)',
      errorMessage: `Security Alert: Rejected "${file.name}". Detected ZIP/archive signature (${hex}) rather than a valid PDF document (%PDF / 25 50 44 46).`,
    };
  }

  // Shell script / shebang (#!)
  if (bytes[0] === 0x23 && bytes[1] === 0x21) {
    return {
      valid: false,
      hexSignature: hex,
      detectedType: 'Executable Script (#!)',
      errorMessage: `Security Alert: Rejected "${file.name}". Detected script shebang signature (${hex}) instead of %PDF (25 50 44 46).`,
    };
  }

  return {
    valid: false,
    hexSignature: hex,
    detectedType: `Unsupported signature (${hex})`,
    errorMessage: `Security Alert: Rejected "${file.name}". File signature (${hex}) does not match the required PDF header %PDF (25 50 44 46).`,
  };
}
