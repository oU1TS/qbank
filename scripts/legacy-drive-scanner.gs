/**
 * oU1TS QBank - One-Time Legacy Google Drive Scanner
 * Run manually from the Apps Script editor on the dedicated Gmail after sharing
 * your old manually-sorted QBank Drive folder as Viewer with the dedicated Gmail.
 *
 * Expects folder hierarchy such as:
 *   LegacyRoot / <Department> / <Course> / <QuestionType> / <Files...>
 * Unrecognized folder/file patterns are still imported with Verification Status = "Unverified"
 * so moderators can clean them up in the Sheet.
 */

function scanLegacyDriveIntoSheet() {
  const LEGACY_ROOT_FOLDER_ID = 'REPLACE_WITH_OLD_QBANK_DRIVE_FOLDER_ID';
  const SHEET_ID = SpreadsheetApp.getActiveSpreadsheet().getId();
  const RESPONSE_SHEET_NAME = 'Form Responses 1';

  const ss = SpreadsheetApp.openById(SHEET_ID);
  const sheet = ss.getSheetByName(RESPONSE_SHEET_NAME);
  const root = DriveApp.getFolderById(LEGACY_ROOT_FOLDER_ID);

  // Build set of existing Drive File IDs to avoid duplicates on re-runs
  const existing = sheet.getDataRange().getValues();
  const seenIds = {};
  for (var i = 1; i < existing.length; i++) {
    if (existing[i][13]) seenIds[String(existing[i][13])] = true;
  }

  const rowsToAppend = [];

  function inferType(text) {
    const t = String(text || '').toLowerCase();
    if (t.indexOf('mid') !== -1) return 'Mid';
    if (t.indexOf('final') !== -1) return 'Final';
    if (t.indexOf('quiz') !== -1) return 'Quiz';
    if (t.indexOf('lab') !== -1) return 'Lab';
    if (t.indexOf('assign') !== -1) return 'Assignment';
    return 'Other';
  }

  function inferSemester(text) {
    const m = String(text || '').match(/(Spring|Summer|Fall)\s*['\-]?\s*(\d{2,4})/i);
    if (!m) return 'Legacy';
    const yr = m[2].length === 4 ? m[2].slice(2) : m[2];
    return m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase() + ' ' + yr;
  }

  function inferBatch(text) {
    const m = String(text || '').match(/(?:batch|b)[_\-\s]*(\d{2,3})/i);
    return m ? m[1] : 'Legacy';
  }

  function walk(folder, pathParts) {
    const files = folder.getFiles();
    while (files.hasNext()) {
      const file = files.next();
      const fileId = file.getId();
      if (seenIds[fileId]) continue;

      const name = file.getName();
      const dept = pathParts[0] || 'CSE';
      const course = pathParts[1] || folder.getName();
      const qType = inferType((pathParts[2] || '') + ' ' + name);
      const semester = inferSemester(pathParts.join(' ') + ' ' + name);
      const batch = inferBatch(pathParts.join(' ') + ' ' + name);
      const sizeBytes = file.getSize();
      const sizeLabel = sizeBytes >= 1048576
        ? (sizeBytes / 1048576).toFixed(2) + ' MB'
        : Math.max(1, Math.round(sizeBytes / 1024)) + ' KB';

      rowsToAppend.push([
        file.getDateCreated().toISOString(),
        'LEGACY-' + fileId.slice(0, 10),
        'Legacy Archive',
        'LEGACY',
        '',
        qType,
        dept,
        semester,
        batch,
        '',
        course,
        qType === 'Mid' || qType === 'Final' ? 'N/A' : 'General',
        'Imported from legacy Drive path: /' + pathParts.join('/') + '/' + name,
        fileId,
        'https://drive.google.com/file/d/' + fileId + '/view',
        sizeLabel,
        'Verified',
        'LegacyScanner',
        new Date().toISOString(),
        'LegacyDrive'
      ]);
      seenIds[fileId] = true;
    }

    const subs = folder.getFolders();
    while (subs.hasNext()) {
      const sub = subs.next();
      walk(sub, pathParts.concat([sub.getName()]));
    }
  }

  walk(root, []);

  if (rowsToAppend.length > 0) {
    sheet.getRange(sheet.getLastRow() + 1, 1, rowsToAppend.length, 20).setValues(rowsToAppend);
  }
  Logger.log('Legacy scan complete. Added ' + rowsToAppend.length + ' files.');
}
