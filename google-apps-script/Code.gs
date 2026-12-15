/**
 * Apps Script Web App that receives event registrations (and Art Contest
 * artwork submissions) from the landing page and emails a notification for
 * each one.
 *
 * Setup instructions: see EMAIL_NOTIFICATIONS_SETUP.md in the project root.
 */

// Team notification address for every event EXCEPT Newton (the general
// registration form, and Art Contest submissions). Newton has its own
// address below -- see NEWTON_NOTIFY_EMAIL.
var NOTIFY_EMAIL = 'gallery@omic.spot';

// Team notification address specifically for Newton registrations (used in
// handleNewtonRegistration below). Every other event on the site keeps
// using NOTIFY_EMAIL above.
var NEWTON_NOTIFY_EMAIL = 'cinema@omic.spot';

// Address the one-off test_* helpers at the bottom of this file send their
// simulated registrant/submitter email to, so test runs don't land in a
// real visitor's inbox or in one of the team addresses above. Also where
// every form's team notification gets redirected when the submission came
// from the staging site -- see isStagingRequest_ below.
var TEST_RECIPIENT_EMAIL = 'ayan@dviu.in';

// The staging deployment (omic-hub.vercel.app, or any other Vercel preview
// URL) and the real production site (omic.spot) both point at this exact
// same Web App -- there's only one Apps Script project, one spreadsheet,
// and one set of team addresses behind both. Without this check, testing a
// registration on staging would notify the real team inboxes exactly like
// a real submission on omic.spot would. src/main.js sends which site a
// submission came from as `origin` ('staging' or 'production') on every
// form; this is what each handler below checks before deciding whether its
// team notification goes to the real team address or to
// TEST_RECIPIENT_EMAIL instead. It only affects the TEAM notification --
// the registrant's own confirmation email always goes to the address they
// typed into the form, regardless of which site they used.
function isStagingRequest_(params) {
  return !!(params && params.origin === 'staging');
}

// Display name the registrant-facing confirmation emails are sent under.
// The email still goes out through whichever Google account authorized
// this script (see EMAIL_NOTIFICATIONS_SETUP.md) — this only changes the
// "From" name shown to the recipient, not the underlying sending address.
var SENDER_NAME = 'OMIC Cultural Hub';

// Name of the Google Drive folder artwork submission files are saved into.
// The folder is created automatically on first submission if it doesn't
// already exist.
var ARTWORK_DRIVE_FOLDER_NAME = 'OMIC Art Contest Submissions';

// The "Copy of Art Prize Entries" tracking spreadsheet that Art Contest
// submissions get logged to automatically (see appendArtworkSubmissionToSheet_
// below). The account this script runs as must have edit access to it.
// https://docs.google.com/spreadsheets/d/1gC0ZrcfEyCKFFlMKQHbNzErxD9QVE8FfBIoQjIB9I7U
var ART_PRIZE_SHEET_ID = '1gC0ZrcfEyCKFFlMKQHbNzErxD9QVE8FfBIoQjIB9I7U';
var ART_PRIZE_SHEET_TAB_NAME = 'Sheet1';

// The "Newton Show Registrations" tracking spreadsheet. Same deal as the Art
// Prize sheet above: the account this script runs as needs edit access to it.
// https://docs.google.com/spreadsheets/d/1F6b2quflVCcglnJbVw4ZynmxL1u8Lt9O-h3y4d97Y1o
var NEWTON_SHEET_ID = '1F6b2quflVCcglnJbVw4ZynmxL1u8Lt9O-h3y4d97Y1o';
var NEWTON_SHEET_TAB_NAME = 'Sheet1';

// The "Linocut Workshop Registrations" tracking spreadsheet. Same deal as
// the other per-event sheets above: the account this script runs as needs
// edit access to it. Its tab is named "Registrations", not after the
// spreadsheet itself -- columns are Name, Email, Phone, Registration
// timestamp, Paid?.
// https://docs.google.com/spreadsheets/d/17TAjudExG1oB943qrMzxigPxaNhlyO7Y8M9BEE2T3eQ
var LINOCUT_WORKSHOP_SHEET_ID = '17TAjudExG1oB943qrMzxigPxaNhlyO7Y8M9BEE2T3eQ';
var LINOCUT_WORKSHOP_SHEET_TAB_NAME = 'Registrations';

// The "Unspoken Workshop Registrations" tracking spreadsheet. Same deal as
// the other per-event sheets above: the account this script runs as needs
// edit access to it. Its tab is named "Registrations", not after the
// spreadsheet itself -- columns are Name, Email, Phone, Registration
// timestamp, Paid?.
// https://docs.google.com/spreadsheets/d/17oedhPau1v56DFFNNKLhU-475oHuA_KSdaAPqiE4mRA
var UNSPOKEN_WORKSHOP_SHEET_ID = '17oedhPau1v56DFFNNKLhU-475oHuA_KSdaAPqiE4mRA';
var UNSPOKEN_WORKSHOP_SHEET_TAB_NAME = 'Registrations';

// Newton has 50 confirmed seats, then a 30-person waitlist (80 total)
// before registrations close.
var NEWTON_CONFIRMED_SEATS = 50;
var NEWTON_WAITLIST_SEATS = 30;

// Shown on the Newton event page under "Things to Note", and copied into
// every registrant's confirmation email (see buildNewtonConfirmationHtml_
// and sendNewtonConfirmation_ below) so the two stay in sync.
var NEWTON_THINGS_TO_NOTE = [
  'Please arrive 30 minutes before the show starts to allow time for seating and parking.',
  "While you're here, grab some drinks and popcorn at our café.",
  'Paid parking is available at the venue.',
  'Please keep your ticket ready before you enter the theatre.',
  'The theatre can get cool, so bring a light layer.',
];

// A single booking can reserve at most this many seats. The form only ever
// sends 1 or 2 (see the "Number of Guests" radio bubbles in newton.html /
// src/main.js), but this is clamped server-side too so a malformed or
// tampered request can't request more.
var NEWTON_MAX_GUESTS_PER_BOOKING = 2;

// Team notification address for Andha Yug registrations (used in
// handleAndhaYugRegistration below) -- matches the "Know More" contact
// email shown on the Andha Yug page itself, same as Newton has its own
// dedicated address (see NEWTON_NOTIFY_EMAIL above).
var ANDHA_YUG_NOTIFY_EMAIL = 'cinema@omic.spot';

// The "Andha Yug Show Registrations" tracking spreadsheet. Same deal as the
// other per-event sheets above: the account this script runs as needs edit
// access to it. Columns: Name, Phone number, Email, Registration timestamp,
// Guests, 2nd Guest Contact, Status, Booking Code.
// https://docs.google.com/spreadsheets/d/1s-e2rYvR2zyV01OOtYt8pHn21JCsQOBpSIr1gUJa6AE
var ANDHA_YUG_SHEET_ID = '1s-e2rYvR2zyV01OOtYt8pHn21JCsQOBpSIr1gUJa6AE';
var ANDHA_YUG_SHEET_TAB_NAME = 'Sheet1';

// 50 confirmed seats, then a 90-person waitlist (140 total) before
// registrations close. (Unlike Newton, whose waitlist is 30.)
var ANDHA_YUG_CONFIRMED_SEATS = 50;
var ANDHA_YUG_WAITLIST_SEATS = 90;

// Shown on the Andha Yug event page under "Things to Note", and copied into
// every registrant's confirmation email (see buildAndhaYugConfirmationHtml_
// and sendAndhaYugConfirmation_ below) so the two stay in sync.
var ANDHA_YUG_THINGS_TO_NOTE = [
  'Please arrive 20 minutes before the show starts to allow time for seating and parking.',
  'The reading is performed in Hindi; no subtitles will be provided.',
  'Followed by an interaction with the audience.',
  "While you're here, grab some drinks and snacks at our café.",
  'Paid parking is available at the venue.',
  'Please keep your registration confirmation ready before you enter the theatre.',
];

// Same per-booking cap as Newton -- see NEWTON_MAX_GUESTS_PER_BOOKING above.
var ANDHA_YUG_MAX_GUESTS_PER_BOOKING = 2;

// The "Suron ka Safar Regn" tracking spreadsheet. Same deal as the other
// per-event sheets above: the account this script runs as needs edit
// access to it (it's owned by that same account here, so no sharing step
// was needed). Columns: Name, Phone number, Email, Registration timestamp,
// Guests, Status, Booking Code. Unlike Newton/Andha Yug, there's no seat
// cap or waitlist for this show -- every registration is for exactly 1
// guest (the page's "Guests" field is a frozen, disabled stepper showing
// 1) and is simply logged here via appendSuronKaSafarRegistrationToSheet_
// below, called from handleRegistration's generic flow.
// https://docs.google.com/spreadsheets/d/1qQA1vhQj_V-N3q9fO6Bz8mQw4RW-tBFUV1H0X17hg-0
var SURON_KA_SAFAR_SHEET_ID = '1qQA1vhQj_V-N3q9fO6Bz8mQw4RW-tBFUV1H0X17hg-0';
var SURON_KA_SAFAR_SHEET_TAB_NAME = 'Sheet1';

function doPost(e) {
  var params = (e && e.parameter) || {};
  var formType = params.formType || 'registration';

  if (formType === 'artwork') {
    return handleArtworkSubmission(params);
  }

  if (formType === 'newtonRegistration') {
    return handleNewtonRegistration(params);
  }

  if (formType === 'andhaYugRegistration') {
    return handleAndhaYugRegistration(params);
  }

  return handleRegistration(params);
}

function handleRegistration(params) {
  var timestamp = params.timestamp || new Date().toISOString();
  var eventName = params.event || 'OMIC Cultural Hub';
  var eventDate = params.eventDate || '';
  var eventTime = params.eventTime || '';
  var eventVenue = params.eventVenue || '';
  var eventBlurb = params.eventBlurb || '';
  var name = params.name || '';
  var phone = params.phone || '';
  var email = params.email || '';
  var staging = isStagingRequest_(params);

  // 1. Notify the team, same as before -- unless this came from the
  // staging site, in which case redirect it to TEST_RECIPIENT_EMAIL (see
  // isStagingRequest_) so testing on staging doesn't land in the real
  // team inbox.
  var teamEmail = staging ? TEST_RECIPIENT_EMAIL : NOTIFY_EMAIL;
  var subject = (staging ? '[STAGING] ' : '') + 'New registration: ' + eventName;
  var body = [
    'A new registration was just submitted on the event landing page.',
    '',
    'Event: ' + eventName,
    'Name: ' + name,
    'Phone: ' + phone,
    'Email: ' + email,
    'Submitted: ' + timestamp,
  ].join('\n');

  MailApp.sendEmail(teamEmail, subject, body);

  // 2. Log Name/Email/Phone/Timestamp to the Linocut Workshop tracking
  // spreadsheet, for registrations on that event specifically. Best-effort,
  // same reasoning as the Art Prize / Newton sheet logging below -- a
  // logging failure shouldn't fail the registration itself.
  if (eventName === 'Linocut Workshop') {
    try {
      appendLinocutWorkshopRegistrationToSheet_({
        name: name,
        email: email,
        phone: phone,
        timestamp: timestamp,
      });
    } catch (err) {
      Logger.log('appendLinocutWorkshopRegistrationToSheet_ failed: ' + err);
    }
  }

  // 2b. Same thing, for the Unspoken Workshop tracking spreadsheet.
  if (eventName === 'UNSPOKEN: Reimagining the Portrait') {
    try {
      appendUnspokenWorkshopRegistrationToSheet_({
        name: name,
        email: email,
        phone: phone,
        timestamp: timestamp,
      });
    } catch (err) {
      Logger.log('appendUnspokenWorkshopRegistrationToSheet_ failed: ' + err);
    }
  }

  // 2c. Suron Ka Safar: logged the same way, but with a Status + Booking
  // Code too (see SURON_KA_SAFAR_SHEET_ID above) -- there's no seat cap, so
  // Status is just a running "CNF N" count rather than anything that can
  // ever flip to waitlisted. bookingCode is carried forward into the
  // confirmation email below (step 3) when this ran successfully.
  var suronKaSafarBookingCode = '';
  var suronKaSafarQrBlob = null;
  if (eventName === 'Suron Ka Safar') {
    try {
      var sksSheet = SpreadsheetApp.openById(SURON_KA_SAFAR_SHEET_ID).getSheetByName(SURON_KA_SAFAR_SHEET_TAB_NAME);
      var sksSeatNumber = sksSheet ? Math.max(0, sksSheet.getLastRow() - 1) + 1 : 1;
      suronKaSafarBookingCode = generateSuronKaSafarBookingCode_();
      appendSuronKaSafarRegistrationToSheet_({
        name: name,
        phone: phone,
        email: email,
        timestamp: timestamp,
        status: 'CNF ' + sksSeatNumber,
        bookingCode: suronKaSafarBookingCode,
      });
      suronKaSafarQrBlob = fetchSuronKaSafarQrBlob_(suronKaSafarBookingCode);
    } catch (err) {
      Logger.log('appendSuronKaSafarRegistrationToSheet_ failed: ' + err);
      suronKaSafarBookingCode = '';
      suronKaSafarQrBlob = null;
    }
  }

  // 3. Confirm the registration to the person who just signed up. This is
  // best-effort: if it fails for any reason (e.g. a malformed address that
  // slipped past client-side validation), the team notification above has
  // already gone out, so we don't want that failure to surface as an error
  // to the visitor's browser.
  if (email) {
    try {
      sendRegistrantConfirmation_({
        email: email,
        name: name,
        eventName: eventName,
        eventDate: eventDate,
        eventTime: eventTime,
        eventVenue: eventVenue,
        eventBlurb: eventBlurb,
        bookingCode: suronKaSafarBookingCode,
        qrBlob: suronKaSafarQrBlob,
      });
    } catch (err) {
      // Swallow — the admin notification already succeeded above.
    }
  }

  return ContentService
    .createTextOutput(JSON.stringify({ result: 'success' }))
    .setMimeType(ContentService.MimeType.JSON);
}

// Writes a registration's Name/Email/Phone/Timestamp into the Linocut
// Workshop tracking spreadsheet (tab "Registrations"). The sheet ships
// with a block of pre-built rows that already have the "Paid?" checkbox
// column (E) set to FALSE, waiting for the first four columns to be filled
// in -- so this fills the first row with a blank Name instead of appending
// after them, landing inside that template instead of past it. Falls back
// to appending a brand new row (with Paid? defaulted to FALSE) once every
// pre-built row has been used.
function appendLinocutWorkshopRegistrationToSheet_(info) {
  var sheet = SpreadsheetApp.openById(LINOCUT_WORKSHOP_SHEET_ID).getSheetByName(LINOCUT_WORKSHOP_SHEET_TAB_NAME);
  if (!sheet) return;

  var lastRow = sheet.getLastRow();
  var targetRow = -1;

  if (lastRow >= 2) {
    var names = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (var i = 0; i < names.length; i++) {
      if (!names[i][0]) {
        targetRow = i + 2;
        break;
      }
    }
  }

  if (targetRow === -1) {
    sheet.appendRow([info.name, info.email, info.phone, info.timestamp, false]);
    return;
  }

  sheet.getRange(targetRow, 1, 1, 4).setValues([[info.name, info.email, info.phone, info.timestamp]]);
}

// Writes a registration's Name/Email/Phone/Timestamp into the Unspoken
// Workshop tracking spreadsheet (tab "Registrations"). Same fill-the-
// template-then-append-past-it behaviour as
// appendLinocutWorkshopRegistrationToSheet_ above.
function appendUnspokenWorkshopRegistrationToSheet_(info) {
  var sheet = SpreadsheetApp.openById(UNSPOKEN_WORKSHOP_SHEET_ID).getSheetByName(UNSPOKEN_WORKSHOP_SHEET_TAB_NAME);
  if (!sheet) return;

  var lastRow = sheet.getLastRow();
  var targetRow = -1;

  if (lastRow >= 2) {
    var names = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (var i = 0; i < names.length; i++) {
      if (!names[i][0]) {
        targetRow = i + 2;
        break;
      }
    }
  }

  if (targetRow === -1) {
    sheet.appendRow([info.name, info.email, info.phone, info.timestamp, false]);
    return;
  }

  sheet.getRange(targetRow, 1, 1, 4).setValues([[info.name, info.email, info.phone, info.timestamp]]);
}

// Appends one row to the "Suron ka Safar Regn" tracking spreadsheet,
// matching its column order: Name, Phone number, Email, Registration
// timestamp, Guests, Status, Booking Code. Called once per registration
// (always 1 guest) from handleRegistration's generic flow above -- see
// SURON_KA_SAFAR_SHEET_ID for why this is a plain append rather than the
// seat-allocation logic Newton/Andha Yug use.
function appendSuronKaSafarRegistrationToSheet_(info) {
  var sheet = SpreadsheetApp.openById(SURON_KA_SAFAR_SHEET_ID).getSheetByName(SURON_KA_SAFAR_SHEET_TAB_NAME);
  if (!sheet) return;

  sheet.appendRow([
    info.name,
    info.phone,
    info.email,
    info.timestamp,
    1,
    info.status,
    info.bookingCode || '',
  ]);
}

// 8-character alphanumeric booking code formatted like "68NF-O8R3" -- same
// format as generateAndhaYugBookingCode_ / generateNewtonBookingCode_
// above, just not shared code between them since each event's generator
// has always lived next to that event's own sheet-writing function here.
function generateSuronKaSafarBookingCode_() {
  var chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  function randomPart(length) {
    var out = '';
    for (var i = 0; i < length; i++) {
      out += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return out;
  }
  return randomPart(4) + '-' + randomPart(4);
}

// Same api.qrserver.com approach as fetchAndhaYugQrBlob_/fetchNewtonQrBlob_
// above -- encodes just the raw booking code string, nothing else.
function fetchSuronKaSafarQrBlob_(bookingCode) {
  try {
    var qrUrl = 'https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=' + encodeURIComponent(bookingCode);
    var response = UrlFetchApp.fetch(qrUrl, { muteHttpExceptions: true });
    if (response.getResponseCode() !== 200) return null;
    return response.getBlob().setName('suron-ka-safar-booking-qr.png');
  } catch (err) {
    Logger.log('fetchSuronKaSafarQrBlob_ failed: ' + err);
    return null;
  }
}

// Sends the registrant their own "you're confirmed" email. `eventDate`,
// `eventTime`, and `eventVenue` are optional — a page that doesn't set the
// corresponding data-event-* attribute (see src/main.js) just gets a
// shorter email without that section, instead of blank/undefined values.
function sendRegistrantConfirmation_(info) {
  var firstName = (info.name || '').trim().split(/\s+/)[0] || 'there';

  var hasDetails = info.eventDate || info.eventTime || info.eventVenue;

  var textLines = [
    'Hi ' + firstName + ',',
    '',
    'Thanks for registering for ' + info.eventName + ". We'll get in touch with you shortly.",
  ];

  if (hasDetails) {
    textLines.push('', 'EVENT DETAILS');
    if (info.eventDate) textLines.push('Date: ' + info.eventDate);
    if (info.eventTime) textLines.push('Time: ' + info.eventTime);
    if (info.eventVenue) textLines.push('Venue: ' + info.eventVenue);
  }

  if (info.eventBlurb) {
    textLines.push('', info.eventBlurb);
  }

  if (info.bookingCode) {
    textLines.push('', 'Booking code: ' + info.bookingCode);
  }

  textLines.push(
    '',
    "We'll be in touch if there's anything else you need before the event. See you there!",
    '',
    '— OMIC Cultural Hub'
  );

  var textBody = textLines.join('\n');
  var htmlBody = buildRegistrantConfirmationHtml_(info, firstName, hasDetails);

  // info.qrBlob is only ever set right now for Suron Ka Safar (see
  // handleRegistration above, which fetches it via
  // fetchSuronKaSafarQrBlob_ once a booking code exists) -- every other
  // caller of this function passes no qrBlob, so inlineImages stays empty
  // for them and nothing changes in their emails.
  var mailOptions = {
    to: info.email,
    subject: "You're registered: " + info.eventName,
    body: textBody,
    htmlBody: htmlBody,
    name: SENDER_NAME,
  };
  if (info.qrBlob) {
    mailOptions.inlineImages = { confirmationQr: info.qrBlob };
  }

  MailApp.sendEmail(mailOptions);
}

function buildRegistrantConfirmationHtml_(info, firstName, hasDetails) {
  var escape = function (value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  };

  var detailsRows = '';
  if (info.eventDate) {
    detailsRows += '<tr><td style="padding:4px 12px 4px 0;color:#8a8378;font-size:13px;white-space:nowrap;">Date</td>' +
      '<td style="padding:4px 0;color:#17140f;font-size:14px;">' + escape(info.eventDate) + '</td></tr>';
  }
  if (info.eventTime) {
    detailsRows += '<tr><td style="padding:4px 12px 4px 0;color:#8a8378;font-size:13px;white-space:nowrap;">Time</td>' +
      '<td style="padding:4px 0;color:#17140f;font-size:14px;">' + escape(info.eventTime) + '</td></tr>';
  }
  if (info.eventVenue) {
    detailsRows += '<tr><td style="padding:4px 12px 4px 0;color:#8a8378;font-size:13px;white-space:nowrap;">Venue</td>' +
      '<td style="padding:4px 0;color:#17140f;font-size:14px;">' + escape(info.eventVenue) + '</td></tr>';
  }

  var detailsBlock = hasDetails
    ? '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:20px 0;border-collapse:collapse;">' +
      detailsRows +
      '</table>'
    : '';

  var blurbBlock = info.eventBlurb
    ? '<p style="margin:0 0 20px;color:#4a4438;font-size:14px;line-height:1.6;">' + escape(info.eventBlurb) + '</p>'
    : '';

  var bookingCodeBlock = info.bookingCode
    ? '<p style="margin:0 0 20px;color:#8a8378;font-size:13px;">Booking code: <strong style="color:#17140f;">' + escape(info.bookingCode) + '</strong></p>'
    : '';

  var qrBlock = info.qrBlob
    ? '<div style="margin:0 0 20px;text-align:center;">' +
        '<img src="cid:confirmationQr" width="200" height="200" alt="Booking QR code" style="display:inline-block;border:1px solid #e6dcc9;border-radius:12px;" />' +
      '</div>'
    : '';

  return (
    '<div style="background:#f4ede1;padding:32px 16px;font-family:Helvetica,Arial,sans-serif;">' +
      '<div style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #e6dcc9;border-radius:16px;padding:32px;">' +
        '<p style="margin:0 0 4px;font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#4a6fe8;">OMIC Cultural Hub</p>' +
        '<h1 style="margin:0 0 20px;font-size:22px;line-height:1.3;color:#17140f;">We’ll get in touch with you shortly, ' + escape(firstName) + '!</h1>' +
        '<p style="margin:0 0 4px;color:#17140f;font-size:15px;line-height:1.6;">' +
          'Thanks for registering for <strong>' + escape(info.eventName) + '</strong>.' +
        '</p>' +
        detailsBlock +
        blurbBlock +
        bookingCodeBlock +
        qrBlock +
        '<p style="margin:24px 0 0;color:#8a8378;font-size:13px;line-height:1.6;">' +
          "We'll be in touch if there's anything else you need before the event. See you there!" +
        '</p>' +
      '</div>' +
    '</div>'
  );
}

function handleArtworkSubmission(params) {
  var timestamp = params.timestamp || new Date().toISOString();
  var eventName = params.event || 'The OMIC Art Contest';

  var name = params.name || '';
  var phone = params.phone || '';
  var email = params.email || '';
  var uaeResident = params.uaeResident || '';
  var artworkTitle = params.artworkTitle || '';
  var discipline = params.discipline || '';
  var mediumMaterial = params.mediumMaterial || '';
  var dimensions = params.dimensions || '';
  var yearCompleted = params.yearCompleted || '';
  var artistStatement = params.artistStatement || '';
  var artistBio = params.artistBio || '';

  var fileName = params.fileName || '';
  var fileMimeType = params.fileMimeType || 'application/octet-stream';
  var fileData = params.fileData || '';

  var fileUrl = '';
  if (fileData) {
    try {
      var bytes = Utilities.base64Decode(fileData);
      var blob = Utilities.newBlob(bytes, fileMimeType, fileName || 'artwork-upload');
      var folder = getOrCreateArtworkFolder();
      var file = folder.createFile(blob);
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      fileUrl = file.getUrl();
    } catch (err) {
      fileUrl = 'Could not save the uploaded file: ' + err;
    }
  }

  var staging = isStagingRequest_(params);
  var teamEmail = staging ? TEST_RECIPIENT_EMAIL : NOTIFY_EMAIL;
  var subject = (staging ? '[STAGING] ' : '') + 'New Art Contest submission: ' + artworkTitle;
  var body = [
    'A new artwork was just submitted on the Art Contest page.',
    '',
    'Event: ' + eventName,
    'Full Name: ' + name,
    'Mobile Number: ' + phone,
    'Email Address: ' + email,
    'UAE Resident: ' + uaeResident,
    'Artwork Title: ' + artworkTitle,
    'Discipline: ' + discipline,
    'Medium / Material: ' + mediumMaterial,
    'Dimensions: ' + dimensions,
    'Year of Completion: ' + yearCompleted,
    'Artist Statement: ' + artistStatement,
    'Short Artist Biography: ' + artistBio,
    'Artwork File: ' + (fileUrl || '(no file received)'),
    'Submitted: ' + timestamp,
  ].join('\n');

  MailApp.sendEmail(teamEmail, subject, body);

  // Log the entry to the tracking spreadsheet, the same way it's been
  // transcribed by hand from these emails so far. Best-effort: if the sheet
  // is unreachable (e.g. a permissions issue) or its layout changed, that
  // shouldn't fail the submission — the team notification above already
  // went out, and this is a convenience on top of it, not the source of
  // truth.
  try {
    appendArtworkSubmissionToSheet_({
      name: name,
      phone: phone,
      email: email,
      uaeResident: uaeResident,
      artworkTitle: artworkTitle,
      discipline: discipline,
      mediumMaterial: mediumMaterial,
      dimensions: dimensions,
      yearCompleted: yearCompleted,
      artistStatement: artistStatement,
      artistBio: artistBio,
      fileUrl: fileUrl,
      timestamp: timestamp,
    });
  } catch (err) {
    // Swallow -- see comment above -- but log it so it's visible in the
    // Apps Script project's Executions log (left sidebar → clock icon) if
    // rows ever stop showing up. A caught error here never surfaces as a
    // red "Error" line in a manual test run, only in that log.
    Logger.log('appendArtworkSubmissionToSheet_ failed: ' + err);
  }

  return ContentService
    .createTextOutput(JSON.stringify({ result: 'success' }))
    .setMimeType(ContentService.MimeType.JSON);
}

// Appends one row to the Art Prize tracking spreadsheet, in the same column
// order the sheet uses: Name, Mobile Number, Email Address, UAE Resident,
// Artwork Title, Discipline, Medium / Material, Dimensions, Year of
// Completion, Artist Statement, Short bio, Art link, Submission Timestamp.
//
// "Short bio" is its own column (added after this integration was first
// written -- earlier entries had it folded into the Artist Statement cell
// by hand instead), so the statement and bio are written separately now,
// matching the current layout.
//
// "Art link" has been sitting empty on every existing row -- nobody's been
// pasting in the uploaded artwork's Drive link by hand. This fills it in
// automatically from the file this script just saved to Drive, if any.
//
// "Submission Timestamp" (column M) was added later too -- rows logged
// before this column existed are simply blank here, same as "Art link" was
// for rows logged before that one existed.
function appendArtworkSubmissionToSheet_(info) {
  var sheet = SpreadsheetApp.openById(ART_PRIZE_SHEET_ID).getSheetByName(ART_PRIZE_SHEET_TAB_NAME);
  if (!sheet) return;

  sheet.appendRow([
    info.name,
    info.phone,
    info.email,
    info.uaeResident,
    info.artworkTitle,
    info.discipline,
    info.mediumMaterial,
    info.dimensions,
    info.yearCompleted,
    info.artistStatement || '',
    info.artistBio || '',
    info.fileUrl || '',
    info.timestamp || '',
  ]);
}

// Newton's registration form: name, phone, email, and a guest count of 1 or
// 2. Seats are limited (50 confirmed, then a 30-person waitlist), so this
// atomically hands out the next 1 or 2 confirmation/waitlist numbers (the
// whole party at once -- see allocateNewtonSeats_), generates one booking
// code + QR code per seat, emails the registrant a single confirmation with
// every seat's code/QR (or a "we're full" note if the whole party doesn't
// fit), and logs one row per seat to the tracking spreadsheet.
function handleNewtonRegistration(params) {
  var timestamp = params.timestamp || new Date().toISOString();
  var name = params.name || '';
  var phone = params.phone || '';
  var email = params.email || '';

  var guestCount = parseInt(params.guestCount, 10);
  if (!guestCount || guestCount < 1) guestCount = 1;
  if (guestCount > NEWTON_MAX_GUESTS_PER_BOOKING) guestCount = NEWTON_MAX_GUESTS_PER_BOOKING;

  // Optional "I'd like to hear about upcoming screenings and events"
  // checkbox -- unlike the mandatory consent checkbox, this doesn't gate
  // submission at all, it's just recorded for the team's awareness (not
  // written to the tracking sheet, which the user doesn't want a new column
  // added to).
  var marketingOptIn = params.marketingOptIn === 'yes';

  // LockService serializes concurrent submissions so two parties landing at
  // the same instant can't both be handed the same confirmation number --
  // each caller waits its turn before reading/incrementing the seat count.
  var lock = LockService.getScriptLock();
  var allocations = [];
  try {
    lock.waitLock(30000);
    allocations = allocateNewtonSeats_(guestCount);
    try {
      if (allocations.length) {
        allocations.forEach(function (allocation) {
          appendNewtonRegistrationToSheet_({
            name: name,
            phone: phone,
            email: email,
            timestamp: timestamp,
            guests: guestCount,
            status: allocation.status,
            bookingCode: allocation.bookingCode,
          });
        });
      } else {
        appendNewtonRegistrationToSheet_({
          name: name,
          phone: phone,
          email: email,
          timestamp: timestamp,
          guests: guestCount,
          status: 'Closed - Not Accepted',
          bookingCode: '',
        });
      }
    } catch (err) {
      // Best-effort, same as the Art Prize sheet logging -- see comment
      // there. Logged so it's visible in Executions if rows go missing.
      Logger.log('appendNewtonRegistrationToSheet_ failed: ' + err);
    }
  } catch (err) {
    Logger.log('Newton seat allocation failed: ' + err);
  } finally {
    try {
      lock.releaseLock();
    } catch (err) {
      // Ignore -- nothing more we can do if releasing itself fails.
    }
  }

  // 1. Notify the team, same pattern as the other form handlers -- unless
  // this came from the staging site, in which case redirect it to
  // TEST_RECIPIENT_EMAIL (see isStagingRequest_) instead of the real
  // Newton team address.
  var staging = isStagingRequest_(params);
  var teamEmail = staging ? TEST_RECIPIENT_EMAIL : NEWTON_NOTIFY_EMAIL;
  var statusSummary = allocations.length
    ? allocations.map(function (a) { return a.status; }).join(', ')
    : 'CLOSED (already full)';
  var subject = (staging ? '[STAGING] ' : '') + 'New Newton registration (' + guestCount + (guestCount === 1 ? ' guest' : ' guests') + '): ' + statusSummary;
  var body = [
    'A new registration was just submitted on the Newton page.',
    '',
    'Name: ' + name,
    'Phone: ' + phone,
    'Email: ' + email,
    'Guests: ' + guestCount,
    'Wants updates on future screenings: ' + (marketingOptIn ? 'Yes' : 'No'),
    'Status: ' + (allocations.length
      ? statusSummary
      : 'Registrations were already full when this arrived -- logged for reference only, no confirmation email sent.'),
    'Booking code(s): ' + (allocations.length ? allocations.map(function (a) { return a.bookingCode; }).join(', ') : '(none)'),
    'Submitted: ' + timestamp,
  ].join('\n');

  MailApp.sendEmail(teamEmail, subject, body);

  // 2. Confirm (or apologize) to the person who just registered. Best-effort,
  // same reasoning as sendRegistrantConfirmation_ above.
  if (email) {
    try {
      if (allocations.length) {
        sendNewtonConfirmation_({
          email: email,
          name: name,
          allocations: allocations,
        });
      } else {
        sendNewtonClosedNotice_({ email: email, name: name });
      }
    } catch (err) {
      Logger.log('Newton confirmation email failed: ' + err);
    }
  }

  return ContentService
    .createTextOutput(JSON.stringify({ result: 'success' }))
    .setMimeType(ContentService.MimeType.JSON);
}

// Reads the current row count from the Newton sheet and hands out the next
// `guestCount` seats as one all-or-nothing block: "CNF 1".."CNF 50", then
// "WL 1".."WL 30", then closed once both are full. A party is never split
// across "fits" and "doesn't fit" -- if there isn't room for every seat the
// party asked for, none are allocated (empty array back) and the whole
// booking is treated as closed, same as handleNewtonRegistration's single-
// seat behaviour before this. Counting existing rows (rather than keeping a
// separate counter cell) means the sheet itself is always the source of
// truth -- and since rows keep accumulating even after capacity is reached
// (see handleNewtonRegistration, which still logs a "Closed - Not Accepted"
// row), the count only ever grows, so once this starts returning closed it
// stays closed. Must be called while holding the script lock.
function allocateNewtonSeats_(guestCount) {
  var sheet = SpreadsheetApp.openById(NEWTON_SHEET_ID).getSheetByName(NEWTON_SHEET_TAB_NAME);
  var currentCount = sheet ? Math.max(0, sheet.getLastRow() - 1) : 0;
  var totalCapacity = NEWTON_CONFIRMED_SEATS + NEWTON_WAITLIST_SEATS;

  if (currentCount + guestCount > totalCapacity) {
    return [];
  }

  var allocations = [];
  for (var i = 0; i < guestCount; i++) {
    var seatNumber = currentCount + 1 + i;
    var status = seatNumber <= NEWTON_CONFIRMED_SEATS
      ? 'CNF ' + seatNumber
      : 'WL ' + (seatNumber - NEWTON_CONFIRMED_SEATS);
    allocations.push({ status: status, bookingCode: generateNewtonBookingCode_(), seatNumber: seatNumber });
  }
  return allocations;
}

// 8-character alphanumeric booking code formatted like "68NF-O8R3".
function generateNewtonBookingCode_() {
  var chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  function randomPart(length) {
    var out = '';
    for (var i = 0; i < length; i++) {
      out += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return out;
  }
  return randomPart(4) + '-' + randomPart(4);
}

// Fetches a QR code PNG for a booking code from a free, key-less QR API,
// for embedding in the confirmation email. Returns null (rather than
// throwing) on any failure, since a missing QR image shouldn't block the
// email itself from sending -- the booking code in the email text still
// works as a fallback reference. `index` keeps each seat's blob filename
// distinct when a single booking sends more than one.
function fetchNewtonQrBlob_(bookingCode, index) {
  try {
    var qrUrl = 'https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=' + encodeURIComponent(bookingCode);
    var response = UrlFetchApp.fetch(qrUrl, { muteHttpExceptions: true });
    if (response.getResponseCode() !== 200) return null;
    return response.getBlob().setName('newton-booking-qr-' + (index || 0) + '.png');
  } catch (err) {
    Logger.log('fetchNewtonQrBlob_ failed: ' + err);
    return null;
  }
}

// Sends one confirmation email covering every seat in the booking (1 or 2).
// `info.allocations` is the array allocateNewtonSeats_ returned: each entry
// gets its own QR code, inlined as cid "newtonQr0", "newtonQr1", etc.
function sendNewtonConfirmation_(info) {
  var firstName = (info.name || '').trim().split(/\s+/)[0] || 'there';
  var allocations = info.allocations;
  var seatCount = allocations.length;
  var confirmedCount = allocations.filter(function (a) { return a.status.indexOf('CNF') === 0; }).length;
  var waitlistCount = seatCount - confirmedCount;
  var allWaitlist = confirmedCount === 0;
  var allConfirmed = waitlistCount === 0;

  var inlineImages = {};
  var qrBlobs = allocations.map(function (allocation, index) {
    var blob = fetchNewtonQrBlob_(allocation.bookingCode, index);
    if (blob) inlineImages['newtonQr' + index] = blob;
    return blob;
  });

  var headline = allConfirmed
    ? "You're confirmed"
    : allWaitlist
      ? "You're on the waitlist"
      : "You're partly confirmed";

  var textLines = [
    'Hi ' + firstName + ',',
    '',
    headline + ' for Newton' + (seatCount > 1 ? ' (' + seatCount + ' guests)' : '') + '.',
    '',
  ];
  allocations.forEach(function (allocation, index) {
    textLines.push('Seat ' + (index + 1) + ' -- Status: ' + allocation.status + ', Booking code: ' + allocation.bookingCode);
  });
  textLines.push(
    '',
    allConfirmed
      ? 'Please keep these codes (and the attached QR codes) handy -- show them at check-in.'
      : allWaitlist
        ? "We'll reach out if confirmed seats open up before the screening."
        : "The confirmed seat(s) above are set -- we'll reach out if the waitlisted seat(s) open up before the screening.",
    '',
    'Newton screens Saturday, October 10, 2026 at 6:00 PM at OMIC Cultural Hub, followed by a Q&A with director Amit Masurkar, actor Pankaj Tripathi, producer Manish Mundra, and moderator Rashmi Devi.',
    '',
    'Things to note:'
  );
  NEWTON_THINGS_TO_NOTE.forEach(function (note) {
    textLines.push('- ' + note);
  });
  textLines.push(
    '',
    '— OMIC Cultural Hub'
  );

  var mailOptions = {
    to: info.email,
    subject: allConfirmed ? "You're confirmed: Newton" : allWaitlist ? "You're on the waitlist: Newton" : "Your Newton booking",
    body: textLines.join('\n'),
    htmlBody: buildNewtonConfirmationHtml_(info, firstName, allocations, qrBlobs),
    name: SENDER_NAME,
  };
  if (Object.keys(inlineImages).length) {
    mailOptions.inlineImages = inlineImages;
  }

  MailApp.sendEmail(mailOptions);
}

function buildNewtonConfirmationHtml_(info, firstName, allocations, qrBlobs) {
  var escape = function (value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  };

  var seatCount = allocations.length;
  var confirmedCount = allocations.filter(function (a) { return a.status.indexOf('CNF') === 0; }).length;
  var allWaitlist = confirmedCount === 0;
  var allConfirmed = confirmedCount === seatCount;

  var introText = allConfirmed
    ? "You're booked in for <strong>Newton</strong>" + (seatCount > 1 ? ' (' + seatCount + ' guests)' : '') + " — a screening followed by a Q&amp;A with director Amit Masurkar, actor Pankaj Tripathi, producer Manish Mundra, and moderator Rashmi Devi."
    : allWaitlist
      ? "You've been added to the waitlist for <strong>Newton</strong>" + (seatCount > 1 ? ' (' + seatCount + ' guests)' : '') + ". We'll reach out if confirmed seats open up before the screening."
      : "Part of your booking for <strong>Newton</strong> is confirmed, and part is on the waitlist — see the breakdown below.";

  var checkInNote = allConfirmed
    ? '<p style="margin:0 0 16px;color:#8a8378;font-size:13px;line-height:1.6;">Please keep these codes (and the QR codes below) handy — show them at check-in.</p>'
    : '';

  var seatRows = allocations.map(function (allocation, index) {
    return (
      '<tr><td style="padding:4px 12px 4px 0;color:#8a8378;font-size:13px;white-space:nowrap;">Seat ' + (index + 1) + '</td>' +
        '<td style="padding:4px 0;color:#17140f;font-size:14px;font-weight:700;">' + escape(allocation.status) +
        ' <span style="color:#8a8378;font-weight:400;letter-spacing:0.04em;">(' + escape(allocation.bookingCode) + ')</span></td></tr>'
    );
  }).join('');

  var qrBlock = qrBlobs.map(function (blob, index) {
    if (!blob) return '';
    return '<img src="cid:newtonQr' + index + '" width="160" height="160" alt="Booking QR code ' + (index + 1) + '" style="display:inline-block;margin:8px;border-radius:8px;" />';
  }).join('');

  var thingsToNoteItems = NEWTON_THINGS_TO_NOTE.map(function (note) {
    return '<li style="margin:0 0 8px;">' + escape(note) + '</li>';
  }).join('');

  var thingsToNoteBlock =
    '<h2 style="margin:24px 0 10px;font-size:15px;color:#17140f;">Things to Note</h2>' +
    '<ul style="margin:0;padding-left:18px;color:#37332b;font-size:13px;line-height:1.6;">' + thingsToNoteItems + '</ul>';

  return (
    '<div style="background:#f4ede1;padding:32px 16px;font-family:Helvetica,Arial,sans-serif;">' +
      '<div style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #e6dcc9;border-radius:16px;padding:32px;">' +
        '<p style="margin:0 0 4px;font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#4a6fe8;">OMIC Cultural Hub</p>' +
        '<h1 style="margin:0 0 20px;font-size:22px;line-height:1.3;color:#17140f;">' +
          (allConfirmed ? "You're confirmed, " : allWaitlist ? "You're on the waitlist, " : 'Hi ') + escape(firstName) + '!' +
        '</h1>' +
        '<p style="margin:0 0 16px;color:#17140f;font-size:15px;line-height:1.6;">' + introText + '</p>' +
        '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 16px;border-collapse:collapse;">' +
          seatRows +
          '<tr><td style="padding:8px 12px 4px 0;color:#8a8378;font-size:13px;white-space:nowrap;">Date</td>' +
            '<td style="padding:8px 0 4px;color:#17140f;font-size:14px;">Saturday, October 10, 2026</td></tr>' +
          '<tr><td style="padding:4px 12px 4px 0;color:#8a8378;font-size:13px;white-space:nowrap;">Time</td>' +
            '<td style="padding:4px 0;color:#17140f;font-size:14px;">6:00 PM</td></tr>' +
          '<tr><td style="padding:4px 12px 4px 0;color:#8a8378;font-size:13px;white-space:nowrap;">Venue</td>' +
            '<td style="padding:4px 0;color:#17140f;font-size:14px;">OMIC Theatre, OMIC Cultural Hub</td></tr>' +
        '</table>' +
        checkInNote +
        '<div style="text-align:center;">' + qrBlock + '</div>' +
        thingsToNoteBlock +
      '</div>' +
    '</div>'
  );
}

function sendNewtonClosedNotice_(info) {
  var firstName = (info.name || '').trim().split(/\s+/)[0] || 'there';
  var textBody = [
    'Hi ' + firstName + ',',
    '',
    "Thanks for your interest in Newton -- unfortunately registrations (including the waitlist) are already full.",
    '',
    "We've noted your interest and will keep you in mind if anything opens up. Keep an eye on our Shows page for future screenings.",
    '',
    '— OMIC Cultural Hub',
  ].join('\n');

  MailApp.sendEmail({
    to: info.email,
    subject: 'Newton registrations are full',
    body: textBody,
    name: SENDER_NAME,
  });
}

// Appends one row to the Newton tracking spreadsheet, matching the sheet's
// live column order: Name, Phone number, Email, Registration timestamp,
// Guests, Status, Booking Code. A 2-guest booking calls this once per seat
// (see handleNewtonRegistration), so two rows share the same Name/Phone/
// Email/Timestamp/Guests but each carry their own seat's Status and Booking
// Code.
function appendNewtonRegistrationToSheet_(info) {
  var sheet = SpreadsheetApp.openById(NEWTON_SHEET_ID).getSheetByName(NEWTON_SHEET_TAB_NAME);
  if (!sheet) return;

  sheet.appendRow([
    info.name,
    info.phone,
    info.email,
    info.timestamp,
    info.guests || 1,
    info.status,
    info.bookingCode || '',
  ]);
}

// Answers the Newton page's on-load "how many seats are left" check. Reads
// straight from the sheet (no lock needed -- this is a best-effort display
// hint, not the source of truth; the real limit is enforced atomically in
// allocateNewtonSeat_ when a submission actually comes in). Returns plain
// JSON normally, or a JSONP-style "callback(...)" wrapper when the caller
// passes one -- see checkNewtonCapacity in src/main.js for why: Apps Script
// Web App responses don't carry CORS headers, so a same-origin <script> tag
// is what lets the page read this cross-origin at all.
function handleNewtonCapacityCheck_(params) {
  var sheet = SpreadsheetApp.openById(NEWTON_SHEET_ID).getSheetByName(NEWTON_SHEET_TAB_NAME);
  var count = sheet ? Math.max(0, sheet.getLastRow() - 1) : 0;
  var totalCapacity = NEWTON_CONFIRMED_SEATS + NEWTON_WAITLIST_SEATS;

  var payload = JSON.stringify({
    totalRegistered: count,
    seatsLeft: Math.max(0, NEWTON_CONFIRMED_SEATS - count),
    waitlistLeft: count >= NEWTON_CONFIRMED_SEATS ? Math.max(0, totalCapacity - count) : NEWTON_WAITLIST_SEATS,
    // Total seats left of any kind (confirmed or waitlist) before
    // registrations close entirely. src/main.js disables the "2 guests"
    // option on the form when this drops to 1, since a 2-seat booking
    // can't fit in a single remaining seat.
    remaining: Math.max(0, totalCapacity - count),
    closed: count >= totalCapacity,
  });

  if (params.callback) {
    return ContentService
      .createTextOutput(params.callback + '(' + payload + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }

  return ContentService
    .createTextOutput(payload)
    .setMimeType(ContentService.MimeType.JSON);
}

// Andha Yug's registration form: name, phone, email, a guest count of 1 or
// 2, and an optional phone/email contact for the 2nd guest. Seats are
// limited (50 confirmed, then a 90-person waitlist), so this atomically
// hands out the next 1 or 2 confirmation/waitlist numbers (the whole party
// at once -- see allocateAndhaYugSeats_), generates one booking code + QR
// code per seat, emails the registrant a single confirmation with every
// seat's code/QR (or a "we're full" note if the whole party doesn't fit),
// and logs one row per seat to the tracking spreadsheet. Structurally
// identical to handleNewtonRegistration above -- see that function's
// comments for the full reasoning -- with the 2nd-guest contact field as
// the one addition.
function handleAndhaYugRegistration(params) {
  var timestamp = params.timestamp || new Date().toISOString();
  var name = params.name || '';
  var phone = params.phone || '';
  var email = params.email || '';
  var secondGuestContact = params.secondGuestContact || '';

  var guestCount = parseInt(params.guestCount, 10);
  if (!guestCount || guestCount < 1) guestCount = 1;
  if (guestCount > ANDHA_YUG_MAX_GUESTS_PER_BOOKING) guestCount = ANDHA_YUG_MAX_GUESTS_PER_BOOKING;

  // The 2nd-guest contact field is optional and only meaningful for a
  // 2-guest booking -- ignore it entirely for a solo registration even if
  // one somehow arrived (e.g. a stale/tampered request).
  if (guestCount < 2) secondGuestContact = '';

  // Optional "I'd like to hear about upcoming shows and events" checkbox --
  // unlike the mandatory consent checkbox, this doesn't gate submission at
  // all, it's just recorded for the team's awareness (not written to the
  // tracking sheet, which the user doesn't want a new column added to --
  // same as Newton).
  var marketingOptIn = params.marketingOptIn === 'yes';

  // LockService serializes concurrent submissions so two parties landing at
  // the same instant can't both be handed the same confirmation number --
  // each caller waits its turn before reading/incrementing the seat count.
  var lock = LockService.getScriptLock();
  var allocations = [];
  try {
    lock.waitLock(30000);
    allocations = allocateAndhaYugSeats_(guestCount);
    try {
      if (allocations.length) {
        allocations.forEach(function (allocation) {
          appendAndhaYugRegistrationToSheet_({
            name: name,
            phone: phone,
            email: email,
            timestamp: timestamp,
            guests: guestCount,
            secondGuestContact: secondGuestContact,
            status: allocation.status,
            bookingCode: allocation.bookingCode,
          });
        });
      } else {
        appendAndhaYugRegistrationToSheet_({
          name: name,
          phone: phone,
          email: email,
          timestamp: timestamp,
          guests: guestCount,
          secondGuestContact: secondGuestContact,
          status: 'Closed - Not Accepted',
          bookingCode: '',
        });
      }
    } catch (err) {
      // Best-effort, same as the Newton sheet logging -- see comment there.
      // Logged so it's visible in Executions if rows go missing.
      Logger.log('appendAndhaYugRegistrationToSheet_ failed: ' + err);
    }
  } catch (err) {
    Logger.log('Andha Yug seat allocation failed: ' + err);
  } finally {
    try {
      lock.releaseLock();
    } catch (err) {
      // Ignore -- nothing more we can do if releasing itself fails.
    }
  }

  // 1. Notify the team, same pattern as the other form handlers -- unless
  // this came from the staging site, in which case redirect it to
  // TEST_RECIPIENT_EMAIL (see isStagingRequest_) instead of the real Andha
  // Yug team address.
  var staging = isStagingRequest_(params);
  var teamEmail = staging ? TEST_RECIPIENT_EMAIL : ANDHA_YUG_NOTIFY_EMAIL;
  var statusSummary = allocations.length
    ? allocations.map(function (a) { return a.status; }).join(', ')
    : 'CLOSED (already full)';
  var subject = (staging ? '[STAGING] ' : '') + 'New Andha Yug registration (' + guestCount + (guestCount === 1 ? ' guest' : ' guests') + '): ' + statusSummary;
  var body = [
    'A new registration was just submitted on the Andha Yug page.',
    '',
    'Name: ' + name,
    'Phone: ' + phone,
    'Email: ' + email,
    'Guests: ' + guestCount,
    '2nd guest contact: ' + (secondGuestContact || '(not provided)'),
    'Wants updates on future shows: ' + (marketingOptIn ? 'Yes' : 'No'),
    'Status: ' + (allocations.length
      ? statusSummary
      : 'Registrations were already full when this arrived -- logged for reference only, no confirmation email sent.'),
    'Booking code(s): ' + (allocations.length ? allocations.map(function (a) { return a.bookingCode; }).join(', ') : '(none)'),
    'Submitted: ' + timestamp,
  ].join('\n');

  MailApp.sendEmail(teamEmail, subject, body);

  // 2. Confirm (or apologize) to the person who just registered. Best-effort,
  // same reasoning as sendRegistrantConfirmation_ above.
  if (email) {
    try {
      if (allocations.length) {
        sendAndhaYugConfirmation_({
          email: email,
          name: name,
          allocations: allocations,
        });
      } else {
        sendAndhaYugClosedNotice_({ email: email, name: name });
      }
    } catch (err) {
      Logger.log('Andha Yug confirmation email failed: ' + err);
    }
  }

  return ContentService
    .createTextOutput(JSON.stringify({ result: 'success' }))
    .setMimeType(ContentService.MimeType.JSON);
}

// Reads the current row count from the Andha Yug sheet and hands out the
// next `guestCount` seats as one all-or-nothing block -- identical logic to
// allocateNewtonSeats_ above (see that function's comments for the full
// reasoning). Must be called while holding the script lock.
function allocateAndhaYugSeats_(guestCount) {
  var sheet = SpreadsheetApp.openById(ANDHA_YUG_SHEET_ID).getSheetByName(ANDHA_YUG_SHEET_TAB_NAME);
  var currentCount = sheet ? Math.max(0, sheet.getLastRow() - 1) : 0;
  var totalCapacity = ANDHA_YUG_CONFIRMED_SEATS + ANDHA_YUG_WAITLIST_SEATS;

  if (currentCount + guestCount > totalCapacity) {
    return [];
  }

  var allocations = [];
  for (var i = 0; i < guestCount; i++) {
    var seatNumber = currentCount + 1 + i;
    var status = seatNumber <= ANDHA_YUG_CONFIRMED_SEATS
      ? 'CNF ' + seatNumber
      : 'WL ' + (seatNumber - ANDHA_YUG_CONFIRMED_SEATS);
    allocations.push({ status: status, bookingCode: generateAndhaYugBookingCode_(), seatNumber: seatNumber });
  }
  return allocations;
}

// 8-character alphanumeric booking code formatted like "68NF-O8R3".
function generateAndhaYugBookingCode_() {
  var chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  function randomPart(length) {
    var out = '';
    for (var i = 0; i < length; i++) {
      out += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return out;
  }
  return randomPart(4) + '-' + randomPart(4);
}

// Fetches a QR code PNG for a booking code from a free, key-less QR API --
// identical to fetchNewtonQrBlob_ above. Returns null (rather than
// throwing) on any failure, since a missing QR image shouldn't block the
// email itself from sending.
function fetchAndhaYugQrBlob_(bookingCode, index) {
  try {
    var qrUrl = 'https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=' + encodeURIComponent(bookingCode);
    var response = UrlFetchApp.fetch(qrUrl, { muteHttpExceptions: true });
    if (response.getResponseCode() !== 200) return null;
    return response.getBlob().setName('andha-yug-booking-qr-' + (index || 0) + '.png');
  } catch (err) {
    Logger.log('fetchAndhaYugQrBlob_ failed: ' + err);
    return null;
  }
}

// Fetches the Andha Yug event poster straight from the live site (the same
// file the show's own page uses: public/posters/andha-yug-thumb.jpg ->
// served at /posters/andha-yug-thumb.jpg) so it can be inlined into an
// email, the same cid-attachment approach as fetchAndhaYugQrBlob_ above --
// using the thumb (960x1200, ~250KB) rather than the full-size poster to
// keep the email reasonably light.
function fetchAndhaYugPosterBlob_() {
  try {
    var posterUrl = 'https://omic.spot/posters/andha-yug-thumb.jpg';
    var response = UrlFetchApp.fetch(posterUrl, { muteHttpExceptions: true });
    if (response.getResponseCode() !== 200) return null;
    return response.getBlob().setName('andha-yug-poster.jpg');
  } catch (err) {
    Logger.log('fetchAndhaYugPosterBlob_ failed: ' + err);
    return null;
  }
}

// Sends one confirmation email covering every seat in the booking (1 or 2).
// `info.allocations` is the array allocateAndhaYugSeats_ returned: each
// entry gets its own QR code, inlined as cid "andhaYugQr0", "andhaYugQr1",
// etc.
function sendAndhaYugConfirmation_(info) {
  var firstName = (info.name || '').trim().split(/\s+/)[0] || 'there';
  var allocations = info.allocations;
  var seatCount = allocations.length;
  var confirmedCount = allocations.filter(function (a) { return a.status.indexOf('CNF') === 0; }).length;
  var waitlistCount = seatCount - confirmedCount;
  var allWaitlist = confirmedCount === 0;
  var allConfirmed = waitlistCount === 0;

  var inlineImages = {};
  var qrBlobs = allocations.map(function (allocation, index) {
    var blob = fetchAndhaYugQrBlob_(allocation.bookingCode, index);
    if (blob) inlineImages['andhaYugQr' + index] = blob;
    return blob;
  });

  var headline = allConfirmed
    ? "You're confirmed"
    : allWaitlist
      ? "You're on the waitlist"
      : "You're partly confirmed";

  var textLines = [
    'Hi ' + firstName + ',',
    '',
    headline + ' for Andha Yug' + (seatCount > 1 ? ' (' + seatCount + ' guests)' : '') + '.',
    '',
  ];
  allocations.forEach(function (allocation, index) {
    textLines.push('Seat ' + (index + 1) + ' -- Status: ' + allocation.status + ', Booking code: ' + allocation.bookingCode);
  });
  textLines.push(
    '',
    allConfirmed
      ? 'Please keep these codes (and the attached QR codes) handy -- show them at check-in.'
      : allWaitlist
        ? "We'll reach out if confirmed seats open up before the show."
        : "The confirmed seat(s) above are set -- we'll reach out if the waitlisted seat(s) open up before the show.",
    '',
    'Andha Yug (A Dramatic Reading in Hindi) plays Sunday, November 1, 2026 at 7:30 PM at OMIC Theatre, OMIC Cultural Hub, followed by an interaction with the audience.',
    '',
    'Things to note:'
  );
  ANDHA_YUG_THINGS_TO_NOTE.forEach(function (note) {
    textLines.push('- ' + note);
  });
  textLines.push(
    '',
    '— OMIC Cultural Hub'
  );

  var mailOptions = {
    to: info.email,
    subject: allConfirmed ? "You're confirmed: Andha Yug" : allWaitlist ? "You're on the waitlist: Andha Yug" : 'Your Andha Yug booking',
    body: textLines.join('\n'),
    htmlBody: buildAndhaYugConfirmationHtml_(info, firstName, allocations, qrBlobs),
    name: SENDER_NAME,
  };
  if (Object.keys(inlineImages).length) {
    mailOptions.inlineImages = inlineImages;
  }

  MailApp.sendEmail(mailOptions);
}

function buildAndhaYugConfirmationHtml_(info, firstName, allocations, qrBlobs) {
  var escape = function (value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  };

  var seatCount = allocations.length;
  var confirmedCount = allocations.filter(function (a) { return a.status.indexOf('CNF') === 0; }).length;
  var allWaitlist = confirmedCount === 0;
  var allConfirmed = confirmedCount === seatCount;

  var introText = allConfirmed
    ? "You're booked in for <strong>Andha Yug</strong>" + (seatCount > 1 ? ' (' + seatCount + ' guests)' : '') + ' — a dramatic reading in Hindi, followed by an interaction with the audience.'
    : allWaitlist
      ? "You've been added to the waitlist for <strong>Andha Yug</strong>" + (seatCount > 1 ? ' (' + seatCount + ' guests)' : '') + ". We'll reach out if confirmed seats open up before the show."
      : "Part of your booking for <strong>Andha Yug</strong> is confirmed, and part is on the waitlist — see the breakdown below.";

  var checkInNote = allConfirmed
    ? '<p style="margin:0 0 16px;color:#8a8378;font-size:13px;line-height:1.6;">Please keep these codes (and the QR codes below) handy — show them at check-in.</p>'
    : '';

  var seatRows = allocations.map(function (allocation, index) {
    return (
      '<tr><td style="padding:4px 12px 4px 0;color:#8a8378;font-size:13px;white-space:nowrap;">Seat ' + (index + 1) + '</td>' +
        '<td style="padding:4px 0;color:#17140f;font-size:14px;font-weight:700;">' + escape(allocation.status) +
        ' <span style="color:#8a8378;font-weight:400;letter-spacing:0.04em;">(' + escape(allocation.bookingCode) + ')</span></td></tr>'
    );
  }).join('');

  var qrBlock = qrBlobs.map(function (blob, index) {
    if (!blob) return '';
    return '<img src="cid:andhaYugQr' + index + '" width="160" height="160" alt="Booking QR code ' + (index + 1) + '" style="display:inline-block;margin:8px;border-radius:8px;" />';
  }).join('');

  var thingsToNoteItems = ANDHA_YUG_THINGS_TO_NOTE.map(function (note) {
    return '<li style="margin:0 0 8px;">' + escape(note) + '</li>';
  }).join('');

  var thingsToNoteBlock =
    '<h2 style="margin:24px 0 10px;font-size:15px;color:#17140f;">Things to Note</h2>' +
    '<ul style="margin:0;padding-left:18px;color:#37332b;font-size:13px;line-height:1.6;">' + thingsToNoteItems + '</ul>';

  return (
    '<div style="background:#f4ede1;padding:32px 16px;font-family:Helvetica,Arial,sans-serif;">' +
      '<div style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #e6dcc9;border-radius:16px;padding:32px;">' +
        '<p style="margin:0 0 4px;font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#4a6fe8;">OMIC Cultural Hub</p>' +
        '<h1 style="margin:0 0 20px;font-size:22px;line-height:1.3;color:#17140f;">' +
          (allConfirmed ? "You're confirmed, " : allWaitlist ? "You're on the waitlist, " : 'Hi ') + escape(firstName) + '!' +
        '</h1>' +
        '<p style="margin:0 0 16px;color:#17140f;font-size:15px;line-height:1.6;">' + introText + '</p>' +
        '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 16px;border-collapse:collapse;">' +
          seatRows +
          '<tr><td style="padding:8px 12px 4px 0;color:#8a8378;font-size:13px;white-space:nowrap;">Date</td>' +
            '<td style="padding:8px 0 4px;color:#17140f;font-size:14px;">Sunday, November 1, 2026</td></tr>' +
          '<tr><td style="padding:4px 12px 4px 0;color:#8a8378;font-size:13px;white-space:nowrap;">Time</td>' +
            '<td style="padding:4px 0;color:#17140f;font-size:14px;">7:30 PM</td></tr>' +
          '<tr><td style="padding:4px 12px 4px 0;color:#8a8378;font-size:13px;white-space:nowrap;">Venue</td>' +
            '<td style="padding:4px 0;color:#17140f;font-size:14px;">OMIC Theatre, OMIC Cultural Hub</td></tr>' +
        '</table>' +
        checkInNote +
        '<div style="text-align:center;">' + qrBlock + '</div>' +
        thingsToNoteBlock +
      '</div>' +
    '</div>'
  );
}

function sendAndhaYugClosedNotice_(info) {
  var firstName = (info.name || '').trim().split(/\s+/)[0] || 'there';
  var textBody = [
    'Hi ' + firstName + ',',
    '',
    "Thanks for your interest in Andha Yug -- unfortunately registrations (including the waitlist) are already full.",
    '',
    "We've noted your interest and will keep you in mind if anything opens up. Keep an eye on our Shows page for future performances.",
    '',
    '— OMIC Cultural Hub',
  ].join('\n');

  MailApp.sendEmail({
    to: info.email,
    subject: 'Andha Yug registrations are full',
    body: textBody,
    name: SENDER_NAME,
  });
}

// Appends one row to the Andha Yug tracking spreadsheet, matching the
// sheet's column order: Name, Phone number, Email, Registration timestamp,
// Guests, 2nd Guest Contact, Status, Booking Code. A 2-guest booking calls
// this once per seat (see handleAndhaYugRegistration), so two rows share the
// same Name/Phone/Email/Timestamp/Guests/2nd Guest Contact but each carry
// their own seat's Status and Booking Code.
function appendAndhaYugRegistrationToSheet_(info) {
  var sheet = SpreadsheetApp.openById(ANDHA_YUG_SHEET_ID).getSheetByName(ANDHA_YUG_SHEET_TAB_NAME);
  if (!sheet) return;

  sheet.appendRow([
    info.name,
    info.phone,
    info.email,
    info.timestamp,
    info.guests || 1,
    info.secondGuestContact || '',
    info.status,
    info.bookingCode || '',
  ]);
}

// Answers the Andha Yug page's on-load "how many seats are left" check --
// identical logic to handleNewtonCapacityCheck_ above (see that function's
// comments for the full reasoning).
function handleAndhaYugCapacityCheck_(params) {
  var sheet = SpreadsheetApp.openById(ANDHA_YUG_SHEET_ID).getSheetByName(ANDHA_YUG_SHEET_TAB_NAME);
  var count = sheet ? Math.max(0, sheet.getLastRow() - 1) : 0;
  var totalCapacity = ANDHA_YUG_CONFIRMED_SEATS + ANDHA_YUG_WAITLIST_SEATS;

  var payload = JSON.stringify({
    totalRegistered: count,
    seatsLeft: Math.max(0, ANDHA_YUG_CONFIRMED_SEATS - count),
    waitlistLeft: count >= ANDHA_YUG_CONFIRMED_SEATS ? Math.max(0, totalCapacity - count) : ANDHA_YUG_WAITLIST_SEATS,
    // Total seats left of any kind (confirmed or waitlist) before
    // registrations close entirely. src/main.js disables the "2 guests"
    // option on the form (and hides the 2nd-guest contact field with it)
    // when this drops to 1, since a 2-seat booking can't fit in a single
    // remaining seat.
    remaining: Math.max(0, totalCapacity - count),
    closed: count >= totalCapacity,
  });

  if (params.callback) {
    return ContentService
      .createTextOutput(params.callback + '(' + payload + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }

  return ContentService
    .createTextOutput(payload)
    .setMimeType(ContentService.MimeType.JSON);
}

// One-time helper for authorizing this script's access to the Andha Yug
// sheet. Run THIS function (not handleAndhaYugRegistration directly -- same
// reasoning as test_handleNewtonRegistration above). Sends one real test
// email to ANDHA_YUG_NOTIFY_EMAIL (the team address) and one to
// TEST_RECIPIENT_EMAIL (standing in for the registrant), and appends one
// real test row to the Andha Yug sheet, all clearly labelled "Authorization
// test" -- check they landed correctly (including the QR image), then
// delete that test row and both test emails.
function test_handleAndhaYugRegistration() {
  handleAndhaYugRegistration({
    timestamp: new Date().toISOString(),
    name: 'Authorization test -- delete me',
    phone: '+971500000000',
    email: TEST_RECIPIENT_EMAIL,
    guestCount: '1',
  });
}

// Same as test_handleAndhaYugRegistration above, but exercises the 2-guest
// booking path (including the optional 2nd-guest contact field): this
// should append TWO rows to the sheet (same name/phone/email/timestamp/
// guests/2nd-guest-contact, each with its own Status -- e.g. "CNF 4, CNF 5"
// -- and its own Booking Code), and send a single confirmation email
// containing two distinct QR codes. Delete both test rows and the test
// email afterward.
function test_handleAndhaYugRegistrationTwoGuests() {
  handleAndhaYugRegistration({
    timestamp: new Date().toISOString(),
    name: 'Authorization test (2 guests) -- delete me',
    phone: '+971500000000',
    email: TEST_RECIPIENT_EMAIL,
    guestCount: '2',
    secondGuestContact: '+971500000001',
  });
}

// One-time helper for authorizing this script's access to the Newton sheet
// (and, the first time, its external-request access for the QR code API --
// see fetchNewtonQrBlob_). Run THIS function (not handleNewtonRegistration
// directly -- same reasoning as test_handleArtworkSubmission below). Sends
// one real test email to NEWTON_NOTIFY_EMAIL (the Newton team address) and
// one to TEST_RECIPIENT_EMAIL (standing in for the registrant), and appends
// one real test row to the Newton sheet, all clearly labelled "Authorization
// test" -- check they landed correctly (including the QR image), then
// delete that test row and both test emails.
function test_handleNewtonRegistration() {
  handleNewtonRegistration({
    timestamp: new Date().toISOString(),
    name: 'Authorization test -- delete me',
    phone: '+971500000000',
    email: TEST_RECIPIENT_EMAIL,
    guestCount: '1',
  });
}

// Same as test_handleNewtonRegistration above, but exercises the 2-guest
// booking path: this should append TWO rows to the sheet (same name/phone/
// email/timestamp/guests, each with its own Status -- e.g. "CNF 4, CNF 5" --
// and its own Booking Code), and send a single confirmation email containing
// two distinct QR codes. Delete both test rows and the test email afterward.
function test_handleNewtonRegistrationTwoGuests() {
  handleNewtonRegistration({
    timestamp: new Date().toISOString(),
    name: 'Authorization test (2 guests) -- delete me',
    phone: '+971500000000',
    email: TEST_RECIPIENT_EMAIL,
    guestCount: '2',
  });
}

// One-time helper for authorizing this script and confirming the Art Prize
// spreadsheet logging works end to end. Run THIS function (not
// handleArtworkSubmission directly -- the editor's Run button calls a
// function with no arguments, so handleArtworkSubmission(params) crashes
// immediately trying to read params.timestamp off undefined; this wrapper
// supplies fake params instead). Running it will prompt you to authorize
// Gmail/Sheets access if you haven't already, then it sends one real test
// email to NOTIFY_EMAIL (the Art Contest's team address) and one to
// TEST_RECIPIENT_EMAIL (standing in for the submitter), and appends one real
// test row to the spreadsheet -- both clearly labelled "Authorization test",
// safe to delete afterward. It deliberately leaves the artwork file fields
// empty, so it does not touch Drive or create anything in the submissions
// folder.
function test_handleArtworkSubmission() {
  handleArtworkSubmission({
    timestamp: new Date().toISOString(),
    event: 'The OMIC Art Contest',
    name: 'Authorization test -- delete me',
    phone: '+971500000000',
    email: TEST_RECIPIENT_EMAIL,
    uaeResident: 'Yes',
    artworkTitle: 'Authorization test',
    discipline: 'Painting',
    mediumMaterial: 'Test',
    dimensions: '10x10cm',
    yearCompleted: '2026',
    artistStatement: 'One-off test run to authorize the script and confirm the spreadsheet logging works end to end.',
    artistBio: 'Safe to delete this row and the matching test email.',
    fileName: '',
    fileMimeType: '',
    fileData: '',
  });
}

// One-time helper for authorizing this script's access to the Linocut
// Workshop sheet. Run THIS function (not handleRegistration directly --
// same reasoning as the other test_* helpers in this file). Sends one real
// test email to TEST_RECIPIENT_EMAIL (standing in for both the team and
// the registrant) and fills in one row of the Linocut Workshop sheet --
// clearly labelled "Authorization test", safe to clear afterward (clear
// the cells rather than deleting the row, so the sheet's FALSE/Paid?
// template stays intact).
function test_handleLinocutWorkshopRegistration() {
  handleRegistration({
    origin: 'staging',
    timestamp: new Date().toISOString(),
    event: 'Linocut Workshop',
    name: 'Authorization test -- clear me',
    phone: '+971500000000',
    email: TEST_RECIPIENT_EMAIL,
  });
}

// One-time helper for authorizing this script's access to the Unspoken
// Workshop sheet. Run THIS function (not handleRegistration directly --
// same reasoning as the other test_* helpers in this file). Sends one real
// test email to TEST_RECIPIENT_EMAIL (standing in for both the team and
// the registrant) and fills in one row of the Unspoken Workshop sheet --
// clearly labelled "Authorization test", safe to clear afterward (clear
// the cells rather than deleting the row, so the sheet's FALSE/Paid?
// template stays intact).
function test_handleUnspokenWorkshopRegistration() {
  handleRegistration({
    origin: 'staging',
    timestamp: new Date().toISOString(),
    event: 'UNSPOKEN: Reimagining the Portrait',
    name: 'Authorization test -- clear me',
    phone: '+971500000000',
    email: TEST_RECIPIENT_EMAIL,
  });
}

// ---------------------------------------------------------------------------
// Andha Yug QR backfill (one-off): the QR code images never made it into
// the original confirmation emails for some registrants (see
// fetchAndhaYugQrBlob_'s UrlFetchApp authorization issue, fixed separately).
// This sends that registrant a short follow-up containing just the QR
// code(s) for their booking, with a "Re:" subject matching their original
// confirmation/waitlist email so it lands grouped with it in their inbox.
// `booking.bookingCodes` covers every seat in ONE registration (1 or 2
// codes) -- call this once per registration, not once per seat.
//
// Needs Gmail access (GmailApp), which this script has never used before
// (every other email here goes out via the lighter-weight MailApp, which
// can't search Sent mail) -- so the FIRST run of this, or of
// test_sendAndhaYugQrBackfillSingle below, will need you to click through
// a new Google authorization prompt in the Apps Script editor. Do that via
// the test function below, not a real booking, the same reasoning as every
// other test_* helper in this file.
//
// IMPORTANT, learned the hard way: do NOT use GmailThread.reply()/replyAll()
// here. Both always reply to the SENDER of the thread's *last* message --
// and every message in these threads was sent BY this same script account
// (registrants never write back), so reply() just emails this account's own
// inbox, not the registrant. We send a fresh GmailApp.sendEmail() straight
// to booking.email instead, which is the actual registrant's address.
function sendAndhaYugQrBackfill_(booking) {
  var email = String((booking && booking.email) || '').trim();
  var bookingCodes = (booking && booking.bookingCodes) || [];
  if (!email) throw new Error('sendAndhaYugQrBackfill_: booking has no email');
  if (!bookingCodes.length) throw new Error('sendAndhaYugQrBackfill_: booking has no bookingCodes');

  var qrBlobs = bookingCodes.map(function (code, index) {
    return fetchAndhaYugQrBlob_(code, index);
  });
  var posterBlob = fetchAndhaYugPosterBlob_();

  var inlineImages = {};
  qrBlobs.forEach(function (blob, index) {
    if (blob) inlineImages['backfillQr' + index] = blob;
  });
  if (posterBlob) inlineImages.backfillPoster = posterBlob;

  var qrBlock = qrBlobs.map(function (blob, index) {
    if (!blob) return '';
    return '<img src="cid:backfillQr' + index + '" width="160" height="160" alt="Booking QR code ' + (index + 1) + '" style="display:inline-block;margin:8px;border-radius:8px;" />';
  }).join('');

  var posterBlock = posterBlob
    ? '<img src="cid:backfillPoster" width="280" alt="Andha Yug event poster" style="display:block;width:280px;max-width:100%;height:auto;margin:20px auto 0;border-radius:8px;" />'
    : '';

  var plural = bookingCodes.length > 1;
  var htmlBody =
    '<div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:0 auto;">' +
      '<p style="font-size:15px;color:#17140f;margin:0 0 16px;">Here\'s your QR code' + (plural ? 's' : '') + ' for tonight\'s show.</p>' +
      '<div style="text-align:center;">' + qrBlock + '</div>' +
      '<p style="font-size:12.5px;color:#8a8378;margin-top:16px;">Booking code' + (plural ? 's' : '') + ': ' + bookingCodes.join(', ') + '</p>' +
      posterBlock +
    '</div>';
  var textBody = "Here's your QR code" + (plural ? 's' : '') + " for tonight's show.\n\nBooking code" +
    (plural ? 's' : '') + ': ' + bookingCodes.join(', ');

  // Find the original Andha Yug confirmation/waitlist email this account
  // sent to this registrant -- purely to borrow its subject line (prefixed
  // "Re:") so the follow-up groups with it in their inbox. We never reply()
  // to it (see note above): we always send straight to `email`.
  var threads = GmailApp.search('to:' + email + ' subject:(Andha Yug) in:sent', 0, 5);
  var subject = "Your QR code for tonight's show";
  var foundOriginalThread = threads.length > 0;
  if (foundOriginalThread) {
    var lastMessage = threads[0].getMessages().slice(-1)[0];
    var originalSubject = lastMessage.getSubject();
    subject = /^re:/i.test(originalSubject) ? originalSubject : 'Re: ' + originalSubject;
  }

  GmailApp.sendEmail(email, subject, textBody, {
    htmlBody: htmlBody,
    inlineImages: inlineImages,
    name: SENDER_NAME,
  });
  return { ok: true, foundOriginalThread: foundOriginalThread, subject: subject, email: email, bookingCodes: bookingCodes };
}

// Sends the backfill to several registrations in one run, pausing briefly
// between sends to stay well under Gmail's rate limits. `bookings` is an
// array of { email, bookingCodes } -- group the rows you were given by
// matching name/phone/email/timestamp first (2 rows sharing all four =
// one 2-guest registration = one entry here with both booking codes).
// Returns a per-booking result list so you can see exactly who succeeded
// and who needs a manual follow-up.
function sendAndhaYugQrBackfillBatch_(bookings) {
  var results = [];
  for (var i = 0; i < bookings.length; i++) {
    try {
      results.push(sendAndhaYugQrBackfill_(bookings[i]));
    } catch (err) {
      results.push({ ok: false, email: bookings[i] && bookings[i].email, error: String(err) });
    }
    Utilities.sleep(1500);
  }
  Logger.log(JSON.stringify(results, null, 2));
  return results;
}

// One-off test run for the QR backfill above, using the test registration
// you supplied (Ayan Saha, 2 confirmed guests, booking codes U71W-IJQT and
// RDQC-KW35). Run THIS function from the Apps Script editor -- it will
// prompt for Gmail authorization the first time, then send an email with
// both QR codes directly to ayan@dviu.in (the registrant's own address).
function test_sendAndhaYugQrBackfillSingle() {
  var result = sendAndhaYugQrBackfill_({
    email: 'ayan@dviu.in',
    bookingCodes: ['U71W-IJQT', 'RDQC-KW35'],
  });
  Logger.log(JSON.stringify(result, null, 2));
}

// ---------------------------------------------------------------------------
// REAL SEND: the final Andha Yug QR-backfill run, from the finalized list
// of 40 registrations (GenerateQRSendEmail_Final.csv), grouped into one
// entry per registration (2 rows sharing name/phone/email/timestamp ->
// both booking codes under one entry, so each registrant gets exactly one
// email covering every seat in their booking). Includes the Ayan Saha /
// ayan@dviu.in row at the bottom of that CSV (CNF 59/60, U71W-IJQT &
// RDQC-KW35) -- the same booking already used for
// test_sendAndhaYugQrBackfillSingle above, included here too per request.
//
// Run THIS function from the Apps Script editor when ready to send for
// real -- it will email all 40 registrants below, pausing 1.5s between
// each. Check the execution log afterwards: sendAndhaYugQrBackfillBatch_
// returns ok:false for any entry that failed, so you can see at a glance
// who needs a manual resend.
function runAndhaYugQrBackfillFinalBatch() {
  var bookings = [
    { email: 'ayushtibra599@gmail.com', bookingCodes: ['KD65-O6VJ'] }, // Ayush
    { email: 'ramkudvan@gmail.com', bookingCodes: ['H6J8-N8HB'] }, // Ramakanth Kudva n
    { email: 'ajayraghuvanshi@gmail.com', bookingCodes: ['LI1P-BC26', 'X8MD-ZKIX'] }, // Ajay Raghuvanshi
    { email: 'Manaswitas@gmail.com', bookingCodes: ['49E8-E00S', 'UAXW-2V9G'] }, // Manaswita Singh
    { email: 'dhanyajay11@gmail.com', bookingCodes: ['O28O-BYYY'] }, // Dhanya Jayakumar
    { email: 'suman_devgan@yahoo.com', bookingCodes: ['FZS1-MS90'] }, // Suman devgan
    { email: 'muffi.bootwala@gmail.com', bookingCodes: ['1AYP-4XEG'] }, // Mufaddal Bootwala
    { email: 'amlesachin@gmail.com', bookingCodes: ['L06W-ZCLG'] }, // Sachin Amle
    { email: 'vidyapshenoy@gmail.com', bookingCodes: ['ZTWV-KOWO', 'H404-Z4SY'] }, // Vidya Praveen Shenoy
    { email: 'abhyshekksharma@gmail.com', bookingCodes: ['6WKD-SN1Q'] }, // Abhishek Sharma
    { email: 'somyamalik312@gmail.com', bookingCodes: ['5VDY-VJGN'] }, // Somya Malik
    { email: 'garimasachdevkapoor@gmail.com', bookingCodes: ['GTDC-SNY1'] }, // Garima Sachdev Kapoor (Oct 27 registration)
    { email: 'ajesh.kumar@gmail.com', bookingCodes: ['DZLI-64M9'] }, // Ajesh kumar TS
    { email: 'souvik.cv.use@gmail.com', bookingCodes: ['VK9X-HZJP'] }, // Souvik Mazumdar
    { email: 'learnwithramya@gmail.com', bookingCodes: ['7JLC-PBNS', 'MAEF-LDBP'] }, // Ramya Lakshmi
    { email: 'aditimaurya15@gmail.com', bookingCodes: ['0FU6-MESV', '4SLV-HYGC'] }, // Aditi maurya
    { email: 'yasir.salman9162@gmail.com', bookingCodes: ['H0FZ-P9XW', 'E4WJ-YBZT'] }, // Salman Yasir
    { email: 'Somya.priyadarahini14@gmail.com', bookingCodes: ['VXE6-F9BT'] }, // Somya priyadarshini
    { email: 'hemakhare@gmail.com', bookingCodes: ['D9LW-E1PV'] }, // Hema Khare
    { email: 'tumpa2805@gmail.com', bookingCodes: ['Y9B7-66XY', '40IG-KCDD'] }, // Dr. Tumpa Banerjee
    { email: 'Vijaynitc06@gmail.com', bookingCodes: ['8AGX-XNRS', '6COI-WR56'] }, // Vijay kumar
    { email: 'Madhuvpkl@gmail.com', bookingCodes: ['K9KC-MPRP'] }, // Madhu Bala
    { email: 'abhitiwari8911@gmail.com', bookingCodes: ['E0VQ-3F2C', '6H8W-9XFS'] }, // Abhishek Tiwari
    { email: 'hartojsinghbhasin@gmail.com', bookingCodes: ['50D1-TROO', 'ZEAT-4PSA'] }, // Hartoj Singh Bhasin
    { email: 'amrishkhandelwal@gmail.com', bookingCodes: ['P2WW-7FN0'] }, // Amrish Khandelwal
    { email: 'nantabharti@gmail.com', bookingCodes: ['64YB-9JSZ', '57M8-0KWF'] }, // Bharti Nanta
    { email: 'vithalgajria@gmail.com', bookingCodes: ['NUH3-B71U', 'EB5F-OZ94'] }, // Vithal Gajria
    { email: 'mkhiara79@gmail.com', bookingCodes: ['UI5H-2D23', 'F6I2-JNYD'] }, // Manish Khiara
    { email: 'harjeetkohli1975@gmail.com', bookingCodes: ['85OX-6WGU', 'CAUN-82MT'] }, // Adv Harjeet kaur
    { email: 'aditya.tata@gmail.com', bookingCodes: ['39TQ-USPF'] }, // Aditya Singh
    { email: 'asif.sssprop@gmail.com', bookingCodes: ['R8Z7-LYJU'] }, // Asif Abdul Hameed
    { email: 'arvindepost@outlook.com', bookingCodes: ['NWVG-U341'] }, // Arvind Kumar
    { email: 'prachibishnoi@gmail.com', bookingCodes: ['5FFP-NF7I', 'B3XN-6XF7'] }, // Prachi Bishnoi
    { email: 'Kanakdxb24@gmail.com', bookingCodes: ['GWIG-DX99', '4VIV-RQC0'] }, // Kanak Tibrewal
    { email: 'vikas.mehta@hotmail.com', bookingCodes: ['4DRO-E841', 'DGGW-EU0V'] }, // vikas
    { email: 'poduval.vinod@gmail.com', bookingCodes: ['ZG6U-6IPK'] }, // Vinod Poduval
    { email: 'rsharmabhavishya@gmail.com', bookingCodes: ['1Y4S-LIO8'] }, // Bhavishya Sharma
    { email: 'garimasachdevkapoor@gmail.com', bookingCodes: ['5UQH-EM6F', 'Q2GR-NE9L'] }, // Garima Sachdev Kapoor (Oct 31 registration -- same person, separate booking)
    { email: 'bhartinanta96@gmail.com', bookingCodes: ['71MQ-L7FK', 'YZKF-4D8J'] }, // Sarthak Sharma
    { email: 'ayan@dviu.in', bookingCodes: ['U71W-IJQT', 'RDQC-KW35'] }, // Ayan Saha (test booking, included per request)
  ];
  var results = sendAndhaYugQrBackfillBatch_(bookings);
  var failed = results.filter(function (r) { return !r.ok; });
  Logger.log(bookings.length + ' bookings processed, ' + failed.length + ' failed.');
  if (failed.length) Logger.log('FAILED: ' + JSON.stringify(failed, null, 2));
}

function getOrCreateArtworkFolder() {
  var folders = DriveApp.getFoldersByName(ARTWORK_DRIVE_FOLDER_NAME);
  if (folders.hasNext()) {
    return folders.next();
  }
  return DriveApp.createFolder(ARTWORK_DRIVE_FOLDER_NAME);
}

// Lets you sanity-check the deployment by opening the Web App URL directly
// in a browser (a GET request) -- and, with ?formType=newtonCapacity, is
// also what the Newton page calls to check remaining seats (see
// handleNewtonCapacityCheck_ above).
function doGet(e) {
  var params = (e && e.parameter) || {};

  if (params.formType === 'newtonCapacity') {
    return handleNewtonCapacityCheck_(params);
  }

  if (params.formType === 'andhaYugCapacity') {
    return handleAndhaYugCapacityCheck_(params);
  }

  return ContentService
    .createTextOutput(JSON.stringify({ status: 'ok', message: 'Registration notification endpoint is live.' }))
    .setMimeType(ContentService.MimeType.JSON);
}
