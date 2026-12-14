// Отдельный проект Apps Script. Доступ к веб-приложению — только владелец.
function doGet() {
  return HtmlService.createHtmlOutputFromFile('Dashboard')
    .setTitle('Как запоминают фотографии')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function getResponses() {
  const id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  if (!id) throw new Error('Задайте SHEET_ID в свойствах скрипта.');
  const tab = SpreadsheetApp.openById(id).getSheetByName('responses');
  if (!tab) throw new Error('Лист responses не найден.');
  const values = tab.getDataRange().getValues();
  return Study.sheet(values);
}
