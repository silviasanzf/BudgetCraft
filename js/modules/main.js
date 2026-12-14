import { registerRenderCallback, registerDriveSyncCallback } from '../core/state.js';
import { render, switchTab, onMonthInputChange, changeMonth } from '../core/navigation.js';
import {
    connectGoogleDrive,
    handleDriveAuthClick,
    disconnectGoogleDrive,
    syncWithGoogleDrive
} from '../core/drive.js';
import {
    openTransactionModal,
    editTransaction,
    closeTransactionModal,
    toggleEnvelopeField,
    autoMatchEnvelope,
    saveTransaction,
    deleteTransaction,
    openEnvelopeModal,
    editEnvelope,
    closeEnvelopeModal,
    saveEnvelope,
    deleteEnvelope,
    applyWizard503020,
    openTransferModal,
    closeTransferModal,
    saveTransfer,
    openRecurringModal,
    closeRecurringModal,
    saveRecurring,
    deleteRecurring,
    applyRecurringForCurrentMonth,
    openAnnualModal,
    closeAnnualModal,
    saveAnnual,
    deleteAnnual,
    createEnvelopeFromAnnual
} from './budget.js';
import {
    openTax2044Modal,
    closeTax2044Modal,
    openChargeRegulModal,
    closeChargeRegulModal,
    calculateChargeRegul,
    openReceiptModal,
    closeReceiptModal,
    printReceipt,
    openIrlModal,
    closeIrlModal,
    calculateIrlRevision,
    applyIrlToDefault,
    openAmortizationModal,
    closeAmortizationModal,
    processAmortizationFile,
    applyExtractedAmortization,
    saveRentalMonthData,
    openRentalSettingsModal,
    closeRentalSettingsModal,
    saveRentalDefaultSettings,
    openWorkInvoiceModal,
    closeWorkInvoiceModal,
    previewWorkFile,
    saveWorkInvoice,
    deleteWorkInvoice,
    viewWorkInvoice,
    closeViewInvoiceModal
} from './rental.js';
import {
    saveSalaryMonthData,
    syncSalaryToBudgetTransactions,
    openTaxNoticeModal,
    editTaxNotice,
    closeTaxNoticeModal,
    saveTaxNotice,
    deleteTaxNotice,
    openPayslipScanModal,
    closePayslipScanModal,
    processPayslipFile,
    applyExtractedPayslip
} from './salaryTax.js';
import {
    openScanModal,
    closeScanModal,
    processImageFile
} from '../utils/ocr.js';

import {
    exportJSON,
    importJSON,
    importCSV,
    openExcelModal,
    closeExcelModal,
    exportExcel
} from '../utils/importExport.js';

if (window.pdfjsLib) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
}

registerRenderCallback(render);
registerDriveSyncCallback(() => {
    import('../core/drive.js').then(m => m.scheduleDriveSync());
});

// Expose toutes les fonctions appelées dans le HTML via onclick / onchange / onsubmit
Object.assign(window, {
    render,
    switchTab,
    onMonthInputChange,
    changeMonth,
    connectGoogleDrive,
    handleDriveAuthClick,
    disconnectGoogleDrive,
    syncWithGoogleDrive,
    openTransactionModal,
    editTransaction,
    closeTransactionModal,
    toggleEnvelopeField,
    autoMatchEnvelope,
    saveTransaction,
    deleteTransaction,
    openEnvelopeModal,
    editEnvelope,
    closeEnvelopeModal,
    saveEnvelope,
    deleteEnvelope,
    applyWizard503020,
    openTransferModal,
    closeTransferModal,
    saveTransfer,
    openRecurringModal,
    closeRecurringModal,
    saveRecurring,
    deleteRecurring,
    applyRecurringForCurrentMonth,
    openAnnualModal,
    closeAnnualModal,
    saveAnnual,
    deleteAnnual,
    createEnvelopeFromAnnual,
    openTax2044Modal,
    closeTax2044Modal,
    openChargeRegulModal,
    closeChargeRegulModal,
    calculateChargeRegul,
    openReceiptModal,
    closeReceiptModal,
    printReceipt,
    openIrlModal,
    closeIrlModal,
    calculateIrlRevision,
    applyIrlToDefault,
    openAmortizationModal,
    closeAmortizationModal,
    processAmortizationFile,
    applyExtractedAmortization,
    saveRentalMonthData,
    openRentalSettingsModal,
    closeRentalSettingsModal,
    saveRentalDefaultSettings,
    openWorkInvoiceModal,
    closeWorkInvoiceModal,
    previewWorkFile,
    saveWorkInvoice,
    deleteWorkInvoice,
    viewWorkInvoice,
    closeViewInvoiceModal,
    saveSalaryMonthData,
    syncSalaryToBudgetTransactions,
    openTaxNoticeModal,
    editTaxNotice,
    closeTaxNoticeModal,
    saveTaxNotice,
    deleteTaxNotice,
    openPayslipScanModal,
    closePayslipScanModal,
    processPayslipFile,
    applyExtractedPayslip,
    openScanModal,
    closeScanModal,
    processImageFile,
    exportJSON,
    importJSON,
    importCSV,
    openExcelModal,
    closeExcelModal,
    exportExcel
});

render();
