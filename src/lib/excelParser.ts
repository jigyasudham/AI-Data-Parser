import * as XLSX from 'xlsx';

export interface SpreadsheetRow {
  doc_link: string;
  record_id: string;
  rera_no: string;
}

/**
 * Parse Excel files (XLS, XLSX) and extract document links
 */
export async function parseExcelFile(file: File): Promise<SpreadsheetRow[]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        
        // Get first sheet
        const sheetName = workbook.SheetNames[0];
        if (!sheetName) {
          reject(new Error("Excel file has no sheets"));
          return;
        }
        
        const worksheet = workbook.Sheets[sheetName];
        const jsonData = XLSX.utils.sheet_to_json<Record<string, any>>(worksheet, { header: 1 });
        
        if (jsonData.length < 2) {
          reject(new Error("Excel file must have header row and at least one data row"));
          return;
        }
        
        // Get headers from first row
        const headers = (jsonData[0] as string[]).map((h) => 
          String(h || '').trim().toLowerCase()
        );
        
        // Find document link column
        const docLinkIdx = headers.findIndex((h) =>
          h.includes("doc_link") || h.includes("doclink") || h.includes("link") || h.includes("url") || h.includes("documents") || h.includes("doc")
        );

        // Find separate XID and Rera No columns
        const xidIdx = headers.findIndex((h) => h === "xid" || h.includes("xid"));
        const reraIdx = headers.findIndex((h, idx) => {
          if (idx === xidIdx) return false;
          return h === "rera no" || h === "rerano" || h === "rera_no" || h.includes("rera no") || h.includes("rera_no") || h.includes("rera");
        });

        // Fallback: if neither XID nor Rera found, look for generic "id" column
        const fallbackIdIdx = (xidIdx === -1 && reraIdx === -1)
          ? headers.findIndex((h) => h === "id" || h.includes("_id"))
          : -1;
        const effectiveXidIdx = xidIdx !== -1 ? xidIdx : fallbackIdIdx;

        if (docLinkIdx === -1) {
          reject(new Error("Excel file must contain a document link column (doc_link, link, url, documents, doc)"));
          return;
        }

        // Parse data rows
        const results: SpreadsheetRow[] = [];
        for (let i = 1; i < jsonData.length; i++) {
          const row = jsonData[i] as any[];
          if (!row || row.length === 0) continue;

          const docLink = String(row[docLinkIdx] || '').trim();
          const record_id = effectiveXidIdx !== -1 ? String(row[effectiveXidIdx] || '').trim() : '';
          const reraNo = reraIdx !== -1 ? String(row[reraIdx] || '').trim() : '';

          if (docLink) {
            results.push({
              doc_link: docLink,
              record_id: record_id,
              rera_no: reraNo,
            });
          }
        }
        
        if (results.length === 0) {
          reject(new Error("No valid document links found in Excel file"));
          return;
        }
        
        resolve(results);
      } catch (error) {
        reject(new Error(`Failed to parse Excel file: ${(error as Error).message}`));
      }
    };
    
    reader.onerror = () => reject(new Error("Failed to read Excel file"));
    reader.readAsArrayBuffer(file);
  });
}

/**
 * Check if a file is an Excel file based on extension
 */
export function isExcelFile(file: File): boolean {
  const ext = file.name.toLowerCase();
  return ext.endsWith('.xls') || ext.endsWith('.xlsx');
}
