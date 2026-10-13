"use client";
import React from "react";
import { useCachedFetch } from "@/utils/cache";

export function MedicalDeclarationPrint({ patientName, patientId, date, notes }) {
  const { data } = useCachedFetch("/api/settings");
  const clinicName = data?.settings?.clinic_name || "DREAM DENTAL CLINIC";

  const hasNotes = notes && notes.trim() !== "";
  const displayPatientName = patientName && patientName.trim() !== "" ? patientName : "_______________________";
  const displayPatientId = patientId ? patientId : "_________________________";
  const displayDate = date ? new Date(date).toLocaleDateString() : new Date().toLocaleDateString();

  const handlePrint = () => {
    const isArabic = localStorage.getItem("dental_language") === "ar";
    const notesHtml = hasNotes
      ? `<div class="notes-box">${notes.replace(/\n/g, "<br/>")}</div>`
      : "";

    const enBody = hasNotes
      ? `<p>I, <strong>${displayPatientName}</strong>, hereby declare that I have truthfully disclosed my complete medical history to the dentist, including any illnesses, allergies, medications, surgeries, or other health conditions that may affect my dental treatment.</p>
         <p><strong>Medical Information:</strong></p>${notesHtml}`
      : `<p>I, <strong>${displayPatientName}</strong>, declare that I am not aware of any medical conditions, chronic diseases, allergies, medications, or other health issues that may affect my dental treatment.</p>`;

    const arBody = hasNotes
      ? `<p>\u0623\u0642\u0631 \u0623\u0646\u0627 / <strong>${displayPatientName}</strong> \u0628\u0623\u0646\u0646\u064a \u0642\u0645\u062a \u0628\u0625\u0628\u0644\u0627\u063a \u0637\u0628\u064a\u0628 \u0627\u0644\u0623\u0633\u0646\u0627\u0646 \u0628\u062c\u0645\u064a\u0639 \u0627\u0644\u0645\u0639\u0644\u0648\u0645\u0627\u062a \u0627\u0644\u0637\u0628\u064a\u0629 \u0627\u0644\u062e\u0627\u0635\u0629 \u0628\u064a\u060c \u0628\u0645\u0627 \u0641\u064a \u0630\u0644\u0643 \u0627\u0644\u0623\u0645\u0631\u0627\u0636\u060c \u0648\u0627\u0644\u062d\u0633\u0627\u0633\u064a\u0629\u060c \u0648\u0627\u0644\u0623\u062f\u0648\u064a\u0629\u060c \u0648\u0627\u0644\u0639\u0645\u0644\u064a\u0627\u062a \u0627\u0644\u062c\u0631\u0627\u062d\u064a\u0629\u060c \u0648\u0623\u064a \u062d\u0627\u0644\u0629 \u0635\u062d\u064a\u0629 \u0642\u062f \u062a\u0624\u062b\u0631 \u0639\u0644\u0649 \u0627\u0644\u0639\u0644\u0627\u062c.</p>
         <p><strong>\u0627\u0644\u0645\u0639\u0644\u0648\u0645\u0627\u062a \u0627\u0644\u0637\u0628\u064a\u0629:</strong></p>${notesHtml}`
      : `<p>\u0623\u0642\u0631 \u0623\u0646\u0627 / <strong>${displayPatientName}</strong> \u0628\u0623\u0646\u0646\u064a \u0644\u0627 \u0623\u0639\u0627\u0646\u064a - \u0639\u0644\u0649 \u062d\u062f \u0639\u0644\u0645\u064a - \u0645\u0646 \u0623\u064a \u0623\u0645\u0631\u0627\u0636 \u0645\u0632\u0645\u0646\u0629 \u0623\u0648 \u062d\u0627\u0644\u0627\u062a \u0635\u062d\u064a\u0629 \u0623\u0648 \u062d\u0633\u0627\u0633\u064a\u0629 \u0623\u0648 \u0623\u062f\u0648\u064a\u0629 \u0642\u062f \u062a\u0624\u062b\u0631 \u0639\u0644\u0649 \u0639\u0644\u0627\u062c\u064a \u0644\u062f\u0649 \u0637\u0628\u064a\u0628 \u0627\u0644\u0623\u0633\u0646\u0627\u0646.</p>`;

    const bodySections = isArabic
      ? `<div class="section-ar">
          <div class="section-label">\u0627\u0644\u0639\u0631\u0628\u064a\u0629</div>
          ${arBody}
        </div>`
      : `<div class="section-en">
          <div class="section-label">English</div>
          ${enBody}
        </div>
        <div class="divider"></div>
        <div class="section-ar">
          <div class="section-label">\u0627\u0644\u0639\u0631\u0628\u064a\u0629</div>
          ${arBody}
        </div>`;

    const html = `<!DOCTYPE html>
<html lang="${isArabic ? "ar" : "en"}" dir="${isArabic ? "rtl" : "ltr"}" translate="no">
<head>
  <meta charset="UTF-8" />
  <meta name="google" content="notranslate" />
  <meta http-equiv="Content-Language" content="ar" />
  <title>${isArabic ? "\u0625\u0642\u0631\u0627\u0631 \u0637\u0628\u064a" : "Medical Declaration"}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: Arial, sans-serif;
      color: #000;
      background: #fff;
      padding: 24px 32px;
      font-size: 14px;
    }
    h1 { font-size: 22px; letter-spacing: 1px; text-align: center; margin-bottom: 4px; }
    h2 { font-size: 16px; font-weight: normal; text-align: center; color: #333; margin-bottom: 14px; }
    .divider { border-top: 1px dashed #aaa; margin: 12px 0; }
    .patient-info { display: flex; flex-direction: column; gap: 7px; font-size: 14px; margin-bottom: 4px; }
    .section-label { font-size: 12px; font-weight: bold; color: #555; text-transform: uppercase; margin-bottom: 8px; }
    .section-en { margin-bottom: 14px; font-size: 14px; line-height: 1.55; }
    .section-ar { margin-bottom: 14px; font-size: 14px; line-height: 1.7; text-align: right; direction: rtl; }
    .notes-box { margin-top: 8px; padding: 8px 10px; border: 1px solid #ccc; border-radius: 4px; min-height: 50px; font-size: 13px; white-space: pre-wrap; }
    .sigs { display: flex; justify-content: space-between; margin-top: 18px; }
    .sig-block { width: 30%; }
    .sig-block div { margin-bottom: 4px; font-size: 13px; }
    .sig-line { border-bottom: 1px solid #000; height: 22px; }
    @media print {
      body { padding: 12px 20px; }
      @page { margin: 1cm; size: A4; }
    }
  </style>
</head>
<body>
  <h1>${clinicName.toUpperCase()}</h1>
  <h2>${isArabic ? "\u0646\u0645\u0648\u0630\u062c \u0625\u0642\u0631\u0627\u0631 \u0627\u0644\u062a\u0627\u0631\u064a\u062e \u0627\u0644\u0637\u0628\u064a" : "Medical History Declaration Form"}</h2>
  <div class="divider"></div>
  <div class="patient-info">
    <div><strong>${isArabic ? "\u0627\u0633\u0645 \u0627\u0644\u0645\u0631\u064a\u0636:" : "Patient Name:"}</strong> ${displayPatientName}</div>
    <div><strong>${isArabic ? "\u0631\u0642\u0645 \u0627\u0644\u0645\u0631\u064a\u0636:" : "Patient ID:"}</strong> ${displayPatientId}</div>
    <div><strong>${isArabic ? "\u0627\u0644\u062a\u0627\u0631\u064a\u062e:" : "Date:"}</strong> ${displayDate}</div>
  </div>
  <div class="divider"></div>
  ${bodySections}
  <div class="divider"></div>
  <div class="sigs">
    <div class="sig-block">
      <div>${isArabic ? "\u062a\u0648\u0642\u064a\u0639 \u0627\u0644\u0645\u0631\u064a\u0636:" : "Patient Signature:"}</div>
      <div class="sig-line"></div>
    </div>
    <div class="sig-block">
      <div>${isArabic ? "\u062a\u0648\u0642\u064a\u0639 \u0637\u0628\u064a\u0628 \u0627\u0644\u0623\u0633\u0646\u0627\u0646:" : "Dentist Signature:"}</div>
      <div class="sig-line"></div>
    </div>
    <div class="sig-block">
      <div>${isArabic ? "\u0627\u0644\u062a\u0627\u0631\u064a\u062e:" : "Date:"}</div>
      <div class="sig-line">${displayDate}</div>
    </div>
  </div>
  <script>
    window.onload = function() { window.print(); window.onafterprint = function() { window.close(); }; };
  <\/script>
</body>
</html>`;

    const win = window.open("", "_blank", "width=794,height=1123");
    win.document.open();
    win.document.write(html);
    win.document.close();
  };

  // Expose the handlePrint function via a data attribute so the parent can call it
  return (
    <button
      id="medical-declaration-print-btn"
      onClick={handlePrint}
      style={{ display: "none" }}
      aria-hidden="true"
    />
  );
}

// Plain factory function — NOT a hook. Returns a print trigger function.
export function createMedicalDeclarationPrinter({ patientName, patientId, date, notes, clinicName }) {
  const hasNotes = notes && notes.trim() !== "";
  const displayPatientName = patientName && patientName.trim() !== "" ? patientName : "_______________________";
  const displayPatientId = patientId ? patientId : "_________________________";
  const displayDate = date ? new Date(date).toLocaleDateString() : new Date().toLocaleDateString();
  const clinic = clinicName || "DREAM DENTAL CLINIC";

  return () => {
    const isArabic =
      typeof window !== "undefined" &&
      localStorage.getItem("dental_language") === "ar";
    const notesHtml = hasNotes
      ? `<div style="margin-top:8px;padding:8px 10px;border:1px solid #ccc;border-radius:4px;min-height:50px;white-space:pre-wrap;font-size:13px;">${(notes || "").replace(/\n/g, "<br/>")}</div>`
      : "";

    const enBody = hasNotes
      ? `<p>I, <strong>${displayPatientName}</strong>, hereby declare that I have truthfully disclosed my complete medical history to the dentist, including any illnesses, allergies, medications, surgeries, or other health conditions that may affect my dental treatment.</p>
         <p style="margin-top:8px;"><strong>Medical Information:</strong></p>${notesHtml}`
      : `<p>I, <strong>${displayPatientName}</strong>, declare that I am not aware of any medical conditions, chronic diseases, allergies, medications, or other health issues that may affect my dental treatment.</p>`;

    const arBody = hasNotes
      ? `<p>\u0623\u0642\u0631 \u0623\u0646\u0627 / <strong>${displayPatientName}</strong> \u0628\u0623\u0646\u0646\u064a \u0642\u0645\u062a \u0628\u0625\u0628\u0644\u0627\u063a \u0637\u0628\u064a\u0628 \u0627\u0644\u0623\u0633\u0646\u0627\u0646 \u0628\u062c\u0645\u064a\u0639 \u0627\u0644\u0645\u0639\u0644\u0648\u0645\u0627\u062a \u0627\u0644\u0637\u0628\u064a\u0629 \u0627\u0644\u062e\u0627\u0635\u0629 \u0628\u064a\u060c \u0628\u0645\u0627 \u0641\u064a \u0630\u0644\u0643 \u0627\u0644\u0623\u0645\u0631\u0627\u0636\u060c \u0648\u0627\u0644\u062d\u0633\u0627\u0633\u064a\u0629\u060c \u0648\u0627\u0644\u0623\u062f\u0648\u064a\u0629\u060c \u0648\u0627\u0644\u0639\u0645\u0644\u064a\u0627\u062a \u0627\u0644\u062c\u0631\u0627\u062d\u064a\u0629\u060c \u0648\u0623\u064a \u062d\u0627\u0644\u0629 \u0635\u062d\u064a\u0629 \u0642\u062f \u062a\u0624\u062b\u0631 \u0639\u0644\u0649 \u0627\u0644\u0639\u0644\u0627\u062c.</p>
         <p style="margin-top:8px;"><strong>\u0627\u0644\u0645\u0639\u0644\u0648\u0645\u0627\u062a \u0627\u0644\u0637\u0628\u064a\u0629:</strong></p>${notesHtml}`
      : `<p>\u0623\u0642\u0631 \u0623\u0646\u0627 / <strong>${displayPatientName}</strong> \u0628\u0623\u0646\u0646\u064a \u0644\u0627 \u0623\u0639\u0627\u0646\u064a - \u0639\u0644\u0649 \u062d\u062f \u0639\u0644\u0645\u064a - \u0645\u0646 \u0623\u064a \u0623\u0645\u0631\u0627\u0636 \u0645\u0632\u0645\u0646\u0629 \u0623\u0648 \u062d\u0627\u0644\u0627\u062a \u0635\u062d\u064a\u0629 \u0623\u0648 \u062d\u0633\u0627\u0633\u064a\u0629 \u0623\u0648 \u0623\u062f\u0648\u064a\u0629 \u0642\u062f \u062a\u0624\u062b\u0631 \u0639\u0644\u0649 \u0639\u0644\u0627\u062c\u064a \u0644\u062f\u0649 \u0637\u0628\u064a\u0628 \u0627\u0644\u0623\u0633\u0646\u0627\u0646.</p>`;

    const bodySections = isArabic
      ? `<div class="section-ar">
          <div class="section-label">\u0627\u0644\u0639\u0631\u0628\u064a\u0629</div>
          ${arBody}
        </div>`
      : `<div class="section-en">
          <div class="section-label">English</div>
          ${enBody}
        </div>
        <div class="divider"></div>
        <div class="section-ar">
          <div class="section-label">\u0627\u0644\u0639\u0631\u0628\u064a\u0629</div>
          ${arBody}
        </div>`;

    const html = `<!DOCTYPE html>
<html lang="ar" translate="no">
<head>
  <meta charset="UTF-8" />
  <meta name="google" content="notranslate" />
  <title>${isArabic ? "\u0625\u0642\u0631\u0627\u0631 \u0637\u0628\u064a" : "Medical Declaration"}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: Arial, sans-serif; color: #000; background: #fff; padding: 24px 32px; font-size: 14px; }
    h1 { font-size: 22px; letter-spacing: 1px; text-align: center; margin-bottom: 4px; }
    h2 { font-size: 16px; font-weight: normal; text-align: center; color: #333; margin-bottom: 14px; }
    .divider { border-top: 1px dashed #aaa; margin: 12px 0; }
    .patient-info { display: flex; flex-direction: column; gap: 7px; font-size: 14px; margin-bottom: 4px; }
    .section-label { font-size: 12px; font-weight: bold; color: #555; text-transform: uppercase; margin-bottom: 8px; }
    .section-en { margin-bottom: 14px; font-size: 14px; line-height: 1.55; }
    .section-ar { margin-bottom: 14px; font-size: 14px; line-height: 1.7; text-align: right; direction: rtl; }
    .sigs { display: flex; justify-content: space-between; margin-top: 18px; }
    .sig-block { width: 30%; }
    .sig-block div { margin-bottom: 4px; font-size: 13px; }
    .sig-line { border-bottom: 1px solid #000; height: 22px; }
    p { margin-top: 0; margin-bottom: 8px; }
    @media print { body { padding: 12px 20px; } @page { margin: 1cm; size: A4; } }
  </style>
</head>
<body>
  <h1>${clinic.toUpperCase()}</h1>
  <h2>${isArabic ? "\u0646\u0645\u0648\u0630\u062c \u0625\u0642\u0631\u0627\u0631 \u0627\u0644\u062a\u0627\u0631\u064a\u062e \u0627\u0644\u0637\u0628\u064a" : "Medical History Declaration Form"}</h2>
  <div class="divider"></div>
  <div class="patient-info">
    <div><strong>${isArabic ? "\u0627\u0633\u0645 \u0627\u0644\u0645\u0631\u064a\u0636:" : "Patient Name:"}</strong> ${displayPatientName}</div>
    <div><strong>${isArabic ? "\u0631\u0642\u0645 \u0627\u0644\u0645\u0631\u064a\u0636:" : "Patient ID:"}</strong> ${displayPatientId}</div>
    <div><strong>${isArabic ? "\u0627\u0644\u062a\u0627\u0631\u064a\u062e:" : "Date:"}</strong> ${displayDate}</div>
  </div>
  <div class="divider"></div>
  ${bodySections}
  <div class="divider"></div>
  <div class="sigs">
    <div class="sig-block"><div>${isArabic ? "\u062a\u0648\u0642\u064a\u0639 \u0627\u0644\u0645\u0631\u064a\u0636:" : "Patient Signature:"}</div><div class="sig-line"></div></div>
    <div class="sig-block"><div>${isArabic ? "\u062a\u0648\u0642\u064a\u0639 \u0637\u0628\u064a\u0628 \u0627\u0644\u0623\u0633\u0646\u0627\u0646:" : "Dentist Signature:"}</div><div class="sig-line"></div></div>
    <div class="sig-block"><div>${isArabic ? "\u0627\u0644\u062a\u0627\u0631\u064a\u062e:" : "Date:"}</div><div class="sig-line">${displayDate}</div></div>
  </div>
  <script>window.onload=function(){window.print();window.onafterprint=function(){window.close();};};<\/script>
</body>
</html>`;

    const win = window.open("", "_blank", "width=794,height=1123");
    if (win) {
      win.document.open();
      win.document.write(html);
      win.document.close();
    }
  };
}
