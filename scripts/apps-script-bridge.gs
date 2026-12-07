/**
 * oU1TS QBank - Google Apps Script Backend Bridge
 * Deploy from the dedicated Gmail's Google Sheet (Extensions -> Apps Script).
 * Deploy as: Web App -> Execute as: Me -> Who has access: Anyone.
 *
 * Required Script Properties (Project Settings -> Script Properties):
 *   ROOT_FOLDER_ID   : Google Drive folder ID for "Archive" inside oU1TS-QBank-Storage
 *   SHEET_ID         : Google Sheet ID of "oU1TS_QBank_Master"
 *   FORM_ID          : Google Form ID linked to "Form Responses 1" (optional; falls back to Sheet append if blank)
 *   SUPABASE_URL     : Central Supabase Project URL (e.g. https://xxxx.supabase.co)
 *   SUPABASE_ANON_KEY: Central Supabase Anon Key
 *   MODERATOR_EMAILS : Comma-separated moderator emails (fallback if not checking Supabase project_tags)
 */

const RESPONSE_SHEET_NAME = 'Form Responses 1';

function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function getConfig() {
  const props = PropertiesService.getScriptProperties();
  return {
    rootFolderId: props.getProperty('ROOT_FOLDER_ID') || '',
    sheetId: props.getProperty('SHEET_ID') || SpreadsheetApp.getActiveSpreadsheet().getId(),
    formId: props.getProperty('FORM_ID') || '',
    supabaseUrl: (props.getProperty('SUPABASE_URL') || '').replace(/\/+$/, ''),
    supabaseAnonKey: props.getProperty('SUPABASE_ANON_KEY') || '',
    moderatorEmails: (props.getProperty('MODERATOR_EMAILS') || '')
      .split(',')
      .map(s => s.trim().toLowerCase())
      .filter(Boolean)
  };
}

/**
 * Verify a Supabase access token via /auth/v1/user and optionally fetch profile tags.
 */
function verifySupabaseUser(accessToken, cfg) {
  if (!accessToken || !cfg.supabaseUrl || !cfg.supabaseAnonKey) {
    throw new Error('Authentication configuration missing or token not provided.');
  }

  const userRes = UrlFetchApp.fetch(cfg.supabaseUrl + '/auth/v1/user', {
    method: 'get',
    headers: {
      Authorization: 'Bearer ' + accessToken,
      apikey: cfg.supabaseAnonKey
    },
    muteHttpExceptions: true
  });

  if (userRes.getResponseCode() !== 200) {
    throw new Error('Invalid or expired Supabase session. Please sign in again.');
  }

  const user = JSON.parse(userRes.getContentText());
  let profile = null;

  try {
    const profRes = UrlFetchApp.fetch(
      cfg.supabaseUrl + '/rest/v1/profiles?id=eq.' + encodeURIComponent(user.id) + '&select=full_name,student_id,department,batch,project_tags',
      {
        method: 'get',
        headers: {
          Authorization: 'Bearer ' + accessToken,
          apikey: cfg.supabaseAnonKey
        },
        muteHttpExceptions: true
      }
    );
    if (profRes.getResponseCode() === 200) {
      const rows = JSON.parse(profRes.getContentText());
      if (rows && rows.length > 0) profile = rows[0];
    }
  } catch (err) {
    // Profile lookup is best-effort
  }

  return { user: user, profile: profile };
}

function isModerator(authInfo, cfg) {
  const email = (authInfo.user.email || '').toLowerCase();
  if (cfg.moderatorEmails.indexOf(email) !== -1) return true;
  const tags = (authInfo.profile && authInfo.profile.project_tags) || [];
  return tags.indexOf('qbank_mod') !== -1 || tags.indexOf('admin') !== -1;
}

function getOrCreateSubfolder(parent, name) {
  const safeName = String(name || 'General').replace(/[\\/:*?"<>|]/g, '-').trim() || 'General';
  const folders = parent.getFoldersByName(safeName);
  if (folders.hasNext()) return folders.next();
  return parent.createFolder(safeName);
}

function buildSortedFolder(rootFolderId, meta) {
  const root = DriveApp.getFolderById(rootFolderId);
  const deptFolder = getOrCreateSubfolder(root, meta.department);
  const courseLabel = meta.courseCode ? (meta.courseCode + ' - ' + meta.courseTitle) : meta.courseTitle;
  const courseFolder = getOrCreateSubfolder(deptFolder, courseLabel);
  const typeFolder = getOrCreateSubfolder(courseFolder, meta.questionType);
  const termName = 'Batch_' + meta.batch + '_' + meta.semester + (meta.section && meta.section !== 'N/A' ? '_Sec_' + meta.section : '');
  return getOrCreateSubfolder(typeFolder, termName);
}

function sanitizeFileName(meta, submissionId, originalName) {
  const extMatch = String(originalName || '').match(/\.[a-zA-Z0-9]+$/);
  const ext = extMatch ? extMatch[0].toLowerCase() : '.pdf';
  const code = (meta.courseCode || meta.courseTitle || 'COURSE').replace(/\s+/g, '');
  const sem = (meta.semester || 'SEM').replace(/\s+/g, '');
  const secPart = (meta.section && meta.section !== 'N/A') ? ('_Sec' + meta.section.replace(/\s+/g, '')) : '';
  return code + '_' + meta.questionType + '_' + sem + '_B' + meta.batch + secPart + '_' + submissionId.slice(0, 6) + ext;
}

/**
 * GET Handler:
 * - ?action=health
 * - ?action=download&fileId=<DRIVE_ID> -> returns { ok, base64, mimeType, name } for CORS-safe JSZip
 * - ?action=catalog -> returns all rows from Form Responses 1 (fallback when Sheets API Key is not set)
 */
function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    const action = params.action || 'health';
    const cfg = getConfig();

    if (action === 'health') {
      return jsonResponse({ ok: true, service: 'oU1TS QBank Bridge', timestamp: new Date().toISOString() });
    }

    if (action === 'download') {
      const fileId = params.fileId;
      if (!fileId) return jsonResponse({ ok: false, error: 'Missing fileId parameter.' });
      const file = DriveApp.getFileById(fileId);
      const blob = file.getBlob();
      return jsonResponse({
        ok: true,
        name: file.getName(),
        mimeType: blob.getContentType(),
        base64: Utilities.base64Encode(blob.getBytes())
      });
    }

    if (action === 'catalog') {
      const ss = SpreadsheetApp.openById(cfg.sheetId);
      const sheet = ss.getSheetByName(RESPONSE_SHEET_NAME);
      if (!sheet) return jsonResponse({ ok: false, error: 'Sheet not found: ' + RESPONSE_SHEET_NAME });
      const values = sheet.getDataRange().getValues();
      return jsonResponse({ ok: true, values: values });
    }

    return jsonResponse({ ok: false, error: 'Unknown action: ' + action });
  } catch (err) {
    return jsonResponse({ ok: false, error: err.message });
  }
}

/**
 * POST Handler:
 * - action === 'submit'   : uploads file to auto-sorted Drive folder + logs Google Form / Sheet entry as Unverified
 * - action === 'moderate' : approves ('Verified') or rejects ('Rejected') a submission row
 */
function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const cfg = getConfig();
    const authInfo = verifySupabaseUser(body.accessToken, cfg);

    if (body.action === 'submit') {
      return handleSubmit(body, authInfo, cfg);
    }

    if (body.action === 'moderate') {
      return handleModerate(body, authInfo, cfg);
    }

    return jsonResponse({ ok: false, error: 'Unsupported POST action.' });
  } catch (err) {
    return jsonResponse({ ok: false, error: err.message });
  }
}

function handleSubmit(body, authInfo, cfg) {
  const meta = body.metadata || {};
  if (!meta.questionType || !meta.department || !meta.semester || !meta.batch || !meta.courseTitle) {
    return jsonResponse({ ok: false, error: 'Missing required question metadata fields.' });
  }

  const isMidOrFinal = meta.questionType === 'Mid' || meta.questionType === 'Final';
  const section = isMidOrFinal ? 'N/A' : (meta.section || '').trim();
  if (!isMidOrFinal && !section) {
    return jsonResponse({ ok: false, error: 'Section is required for non-Mid/Final question types.' });
  }

  if (!body.fileBase64) {
    return jsonResponse({ ok: false, error: 'Missing file payload.' });
  }

  const submissionId = Utilities.getUuid();
  const decoded = Utilities.base64Decode(body.fileBase64);
  const targetFolder = buildSortedFolder(cfg.rootFolderId, {
    department: meta.department,
    courseCode: meta.courseCode || '',
    courseTitle: meta.courseTitle,
    questionType: meta.questionType,
    batch: meta.batch,
    semester: meta.semester,
    section: section
  });

  const cleanName = sanitizeFileName(meta, submissionId, body.fileName);
  const blob = Utilities.newBlob(decoded, body.mimeType || 'application/pdf', cleanName);
  const driveFile = targetFolder.createFile(blob);
  driveFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

  const fileId = driveFile.getId();
  const viewUrl = 'https://drive.google.com/file/d/' + fileId + '/view';
  const sizeBytes = driveFile.getSize();
  const sizeLabel = sizeBytes >= 1048576
    ? (sizeBytes / 1048576).toFixed(2) + ' MB'
    : Math.max(1, Math.round(sizeBytes / 1024)) + ' KB';

  const uploaderName = (authInfo.profile && authInfo.profile.full_name) || authInfo.user.email;
  const uploaderStudentId = (authInfo.profile && authInfo.profile.student_id) || 'N/A';
  const uploaderEmail = authInfo.user.email || '';

  const rowValues = [
    new Date().toISOString(),   // A: Timestamp
    submissionId,               // B: Submission ID
    uploaderName,               // C: Uploader Name
    uploaderStudentId,          // D: Uploader Student ID
    uploaderEmail,              // E: Uploader Email
    meta.questionType,          // F: Question Type
    meta.department,            // G: Department
    meta.semester,              // H: Semester
    String(meta.batch),         // I: Batch
    meta.courseCode || '',      // J: Course Code
    meta.courseTitle,           // K: Course Title
    section,                    // L: Section
    meta.customDetails || '',   // M: Custom Details
    fileId,                     // N: Drive File ID
    viewUrl,                    // O: Drive View URL
    sizeLabel,                  // P: File Size
    'Unverified',               // Q: Verification Status
    '',                         // R: Verified By
    '',                         // S: Verified At
    'FormUpload'                // T: Source
  ];

  // Submit into Google Form if FORM_ID is configured; otherwise append directly to Sheet
  let loggedViaForm = false;
  if (cfg.formId) {
    try {
      const form = FormApp.openById(cfg.formId);
      const items = form.getItems();
      const formResponse = form.createResponse();
      // Map by exact question title so order in Form doesn't break submission
      const fieldMap = {
        'Submission ID': submissionId,
        'Uploader Name': uploaderName,
        'Uploader Student ID': uploaderStudentId,
        'Uploader Email': uploaderEmail,
        'Question Type': meta.questionType,
        'Department': meta.department,
        'Semester': meta.semester,
        'Batch': String(meta.batch),
        'Course Code': meta.courseCode || '',
        'Course Title': meta.courseTitle,
        'Section': section,
        'Custom Details': meta.customDetails || '',
        'Drive File ID': fileId,
        'Drive View URL': viewUrl,
        'File Size': sizeLabel,
        'Verification Status': 'Unverified',
        'Source': 'FormUpload'
      };
      items.forEach(function (item) {
        const title = item.getTitle();
        if (Object.prototype.hasOwnProperty.call(fieldMap, title)) {
          const val = String(fieldMap[title]);
          if (item.getType() === FormApp.ItemType.TEXT) {
            formResponse.withItemResponse(item.asTextItem().createResponse(val));
          } else if (item.getType() === FormApp.ItemType.PARAGRAPH_TEXT) {
            formResponse.withItemResponse(item.asParagraphTextItem().createResponse(val));
          } else if (item.getType() === FormApp.ItemType.MULTIPLE_CHOICE) {
            formResponse.withItemResponse(item.asMultipleChoiceItem().createResponse(val));
          } else if (item.getType() === FormApp.ItemType.LIST) {
            formResponse.withItemResponse(item.asListItem().createResponse(val));
          }
        }
      });
      formResponse.submit();
      loggedViaForm = true;
    } catch (formErr) {
      Logger.log('FormApp submit fallback to Sheet append: ' + formErr.message);
    }
  }

  if (!loggedViaForm) {
    const ss = SpreadsheetApp.openById(cfg.sheetId);
    const sheet = ss.getSheetByName(RESPONSE_SHEET_NAME);
    sheet.appendRow(rowValues);
  }

  return jsonResponse({
    ok: true,
    submissionId: submissionId,
    fileId: fileId,
    viewUrl: viewUrl,
    fileSize: sizeLabel,
    status: 'Unverified',
    loggedViaForm: loggedViaForm
  });
}

function handleModerate(body, authInfo, cfg) {
  if (!isModerator(authInfo, cfg)) {
    return jsonResponse({ ok: false, error: 'Forbidden: Moderator privileges required.' });
  }

  const submissionId = body.submissionId;
  const newStatus = body.status; // 'Verified' or 'Rejected'
  if (!submissionId || (newStatus !== 'Verified' && newStatus !== 'Rejected')) {
    return jsonResponse({ ok: false, error: 'Invalid submissionId or status.' });
  }

  const ss = SpreadsheetApp.openById(cfg.sheetId);
  const sheet = ss.getSheetByName(RESPONSE_SHEET_NAME);
  const data = sheet.getDataRange().getValues();
  const moderatorName = (authInfo.profile && authInfo.profile.full_name) || authInfo.user.email;

  for (var r = 1; r < data.length; r++) {
    if (String(data[r][1]) === String(submissionId)) {
      const rowNum = r + 1;
      sheet.getRange(rowNum, 17).setValue(newStatus);               // Col Q
      sheet.getRange(rowNum, 18).setValue(moderatorName);           // Col R
      sheet.getRange(rowNum, 19).setValue(new Date().toISOString());// Col S
      return jsonResponse({ ok: true, submissionId: submissionId, status: newStatus });
    }
  }

  return jsonResponse({ ok: false, error: 'Submission ID not found.' });
}
