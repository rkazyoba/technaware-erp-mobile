import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RouteProp, useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, View } from 'react-native';
import { safeOpenUrl } from '../utils/safeOpenUrl';
import { navigateToEmailsTab } from '../navigation/navigateToEmailsTab';
import { Text, TextInput } from '../components/AppTypography';
import { approveItem, getApprovalDetail, rejectItem, type ApprovalDetail, type CrmQuotationDetail } from '../api';
import {
  AccountingPeriodOverview,
  BankStatementLinesList,
  BankStatementOverview,
  CashFlowMapOverview,
  CoaAccountOverview,
  CurrencyOverview,
  DepreciationLinesList,
  DepreciationRunOverview,
  ExchangeRateWeekOverview,
  FixedAssetOverview,
  JournalEntryOverview,
  JournalLinesList,
  SupplierWhtTypeOverview,
} from '../components/AccountingDetailPresentation';
import { DetailTabBar } from '../components/DetailTabBar';
import {
  CustomerInvoiceOverview,
  FinanceLinesSection,
  financeCustomerInvoiceHero,
  financePaymentHero,
  financePaymentVoucherHero,
  financeProformaHero,
  financeSupplierInvoiceHero,
  type FinanceHeroMeta,
  PaymentOverview,
  PaymentVoucherOverview,
  ProformaInvoiceOverview,
  SupplierInvoiceOverview,
} from '../components/finance/FinanceDetailPresentation';
import { StaffFinanceApprovalPanel } from '../components/finance/StaffFinanceApprovalPanel';
import { StaffFinanceReadOnlyField } from '../components/finance/StaffFinanceReadOnlyField';
import { MasterDataDetailPresentation } from '../components/MasterDataDetailPresentation';
import { WebPortalSurfacePanel } from '../components/WebPortalSurfacePanel';
import { StatusBadge } from '../components/StatusBadge';
import { TopBar, TopBarIconButton } from '../components/TopBar';
import { colors } from '../constants/colors';
import { outfit } from '../constants/typography';
import { useStaffPortal } from '../context/StaffPortalContext';
import { hrCatalogRouteForDetailKind, isHrCatalogRoute } from '../hooks/hrCatalogPortal';
import { useRecordAccountingDetail } from '../hooks/useRecordAccountingDetail';
import { useRecordFinanceDetail } from '../hooks/useRecordFinanceDetail';
import type { ModulesStackParamList, RecordDetailParams } from '../navigation/moduleStackTypes';
import { canCrud, canCrudOrLegacy, PARTS_MGMT_LEGACY } from '../utils/crudPermissions';
import {
  PART_CONVERSIONS_ROUTE,
  PART_EXPIRATION_ROUTE,
  PARTS_IN_STORE_ROUTE,
  PRICE_CATALOG_ROUTE,
} from '../utils/partsMgmtPortal';
import { styles } from '../styles/appStyles';
import {
  approvalWebDocumentAction,
  logisticsWebDocumentAction,
  parseApprovalCompositeId,
  purchaseOrderWebPdfUrl,
  quotationWebPdfUrl,
} from '../utils/erpDocumentPdfUrls';
import { webErpBaseUrl } from '../utils/webErpUrls';
import { isAccountingApiListModule } from '../utils/accountingPortal';
import { isFinanceReportMobileModule } from '../utils/financeReportPortal';
import { webPathForPortalSurface } from '../utils/portalWebSurfaces';
import { procurementRecordDetailAccessGate } from '../utils/portalModuleAccess';

const TAB_OVERVIEW = 'overview';
const TAB_LINES = 'lines';
const TAB_SOURCING = 'sourcing';

function fmtMoney(n: number | null | undefined, currency?: string | null): string {
  if (n == null || Number.isNaN(n)) return '—';
  const cur = currency?.trim();
  const body = n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return cur ? `${body} ${cur}` : body;
}

function detailTabDefs(kind: RecordDetailParams['detailKind']): { id: string; label: string }[] | null {
  switch (kind) {
    case 'logistics':
    case 'requisition':
    case 'purchase_order':
    case 'purchase_rfq':
    case 'supplier_quotation':
    case 'approval':
    case 'crm_quotation':
    case 'trading_client_request':
    case 'trading_client_quotation':
    case 'trading_sales_order':
      return [
        { id: TAB_OVERVIEW, label: 'Overview' },
        { id: TAB_LINES, label: 'Lines' },
      ];
    case 'finance_customer_invoice':
    case 'finance_proforma_invoice':
    case 'finance_supplier_invoice':
    case 'finance_payment_voucher':
    case 'finance_petty_cash_request':
      return [
        { id: TAB_OVERVIEW, label: 'Overview' },
        { id: TAB_LINES, label: 'Lines' },
      ];
    case 'finance_payment':
    case 'hr_employee':
    case 'hr_leave_balance':
    case 'hr_department':
    case 'hr_position':
    case 'hr_job_grade':
    case 'hr_leave_type':
    case 'hr_payroll_run':
    case 'payslip':
      return [
        { id: TAB_OVERVIEW, label: 'Summary' },
        { id: TAB_LINES, label: 'Lines' },
      ];
    case 'accounting_currency':
    case 'accounting_exchange_rate_week':
    case 'accounting_supplier_wht_type':
    case 'accounting_period':
    case 'accounting_account':
    case 'accounting_fixed_asset':
    case 'accounting_cash_flow_map':
      return [{ id: TAB_OVERVIEW, label: 'Overview' }];
    case 'accounting_journal_entry':
    case 'accounting_depreciation_run':
    case 'accounting_bank_statement':
      return [
        { id: TAB_OVERVIEW, label: 'Overview' },
        { id: TAB_LINES, label: 'Lines' },
      ];
    case 'portal_web_surface':
      return null;
    case 'part':
      return [
        { id: TAB_OVERVIEW, label: 'Overview' },
        { id: TAB_LINES, label: 'Stock' },
      ];
    case 'support':
      return [
        { id: TAB_OVERVIEW, label: 'Details' },
        { id: TAB_LINES, label: 'Messages' },
      ];
    case 'leave':
      return [
        { id: TAB_OVERVIEW, label: 'Overview' },
        { id: TAB_LINES, label: 'Notes' },
      ];
    default:
      return null;
  }
}

function formatWorkflowStatus(raw: string | undefined): string {
  const s = String(raw ?? '').trim();
  if (s === '1' || s.toLowerCase() === 'pending') return 'Pending';
  if (s === '2' || s.toLowerCase() === 'approved') return 'Approved';
  if (s === '3' || s.toLowerCase() === 'rejected') return 'Rejected';
  if (s === '4') return 'Completed';
  if (s === '0') return 'Draft';
  return s || '—';
}

function formatQuotationMoney(n: number | null | undefined): string {
  if (n == null || Number.isNaN(Number(n))) return '—';
  return Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Net before VAT; falls back to total − VAT when `total_selling_price` is absent (older API). */
function quotationNetExclVat(d: Pick<CrmQuotationDetail, 'total_selling_price' | 'total_amount' | 'total_vat'>): number | null {
  const tsp = d.total_selling_price;
  if (tsp != null && !Number.isNaN(Number(tsp))) return Number(tsp);
  if (d.total_amount != null && d.total_vat != null && !Number.isNaN(d.total_amount) && !Number.isNaN(d.total_vat)) {
    return Number((d.total_amount - d.total_vat).toFixed(2));
  }
  return null;
}

function quotationLineAmount(line: CrmQuotationDetail['lines'][number]): number | null {
  if (line.selling_price != null && !Number.isNaN(Number(line.selling_price))) return Number(line.selling_price);
  if (line.unit_price != null && line.quantity != null) {
    return Number((line.quantity * line.unit_price).toFixed(2));
  }
  return null;
}

function hasLoadedBody(kind: RecordDetailParams['detailKind'], sp: ReturnType<typeof useStaffPortal>, params: RecordDetailParams): boolean {
  switch (kind) {
    case 'logistics':
      return Boolean(sp.logisticsDetail);
    case 'requisition':
      return Boolean(sp.requisitionDetail);
    case 'purchase_order':
      return Boolean(sp.purchaseOrderDetail);
    case 'purchase_rfq':
      return Boolean(sp.purchaseRfqDetail);
    case 'supplier_quotation':
      return Boolean(sp.supplierQuotationDetail);
    case 'approval':
      return Boolean(sp.approvalDetail);
    case 'leave':
      return Boolean(sp.leaveDetail);
    case 'part':
      return Boolean(sp.partDetail);
    case 'part_in_store':
      return Boolean(sp.partInStoreDetail);
    case 'part_expiration':
      return Boolean(sp.partExpirationDetail);
    case 'part_conversion':
      return Boolean(sp.partConversionDetail);
    case 'price_catalog':
      return Boolean(sp.priceCatalogDetail);
    case 'product':
      return Boolean(sp.productDetail);
    case 'support':
      return Boolean(sp.supportDetail);
    case 'notification':
      return Boolean(params.notificationPreview);
    case 'stock_line':
      return Boolean(params.stockLine);
    case 'attendance':
      return Boolean(params.attendancePreview);
    case 'crm_customer':
      return Boolean(sp.crmCustomerDetail);
    case 'trading_client':
      return Boolean(sp.tradingClientDetail);
    case 'trading_client_request':
      return Boolean(sp.tradingClientRequestDetail);
    case 'trading_client_quotation':
      return Boolean(sp.tradingClientQuotationDetail);
    case 'trading_sales_order':
      return Boolean(sp.tradingSalesOrderDetail);
    case 'supplier':
      return Boolean(sp.supplierDetail);
    case 'master_unit':
      return Boolean(sp.unitDetail);
    case 'master_category':
      return Boolean(sp.categoryDetail);
    case 'master_bank':
      return Boolean(sp.bankMasterDetail);
    case 'master_bank_branch':
      return Boolean(sp.bankBranchDetail);
    case 'master_mobile_operator':
      return Boolean(sp.mobileOperatorDetail);
    case 'crm_contract':
      return Boolean(sp.crmContractDetail);
    case 'crm_quotation':
      return Boolean(sp.crmQuotationDetail);
    case 'finance_customer_invoice':
    case 'finance_proforma_invoice':
    case 'finance_payment':
    case 'finance_payment_voucher':
    case 'finance_petty_cash_request':
    case 'finance_supplier_invoice':
      return false;
    case 'accounting_currency':
    case 'accounting_exchange_rate_week':
    case 'accounting_supplier_wht_type':
    case 'accounting_period':
    case 'accounting_account':
    case 'accounting_journal_entry':
    case 'accounting_fixed_asset':
    case 'accounting_depreciation_run':
    case 'accounting_bank_statement':
    case 'accounting_cash_flow_map':
      return false;
    case 'portal_web_surface':
      return Boolean(params.portalWebPath?.trim());
    case 'hr_employee':
      return Boolean(sp.employeeDetail);
    case 'hr_leave_balance':
      return Boolean(sp.leaveBalanceDetail);
    case 'hr_department':
      return Boolean(sp.hrCatalog.Departments.detail);
    case 'hr_position':
      return Boolean(sp.hrCatalog.Positions.detail);
    case 'hr_job_grade':
      return Boolean(sp.hrCatalog['Job grades'].detail);
    case 'hr_leave_type':
      return Boolean(sp.hrCatalog['Leave types'].detail);
    case 'hr_payroll_run':
      return Boolean(sp.hrCatalog['Payroll runs'].detail);
    case 'payslip':
      return Boolean(sp.payslipDetail);
    default:
      return false;
  }
}

export function RecordDetailScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<ModulesStackParamList>>();
  const route = useRoute<RouteProp<ModulesStackParamList, 'RecordDetail'>>();
  const params = route.params;
  const {
    moduleRoute,
    detailKind,
    recordId,
    logisticsPath,
    titleHint,
    notificationPreview,
    stockLine,
    stockStoreName,
    attendancePreview,
    portalWebPath,
    portalWebTitle,
    portalWebDescription,
  } = params;

  const [notificationMarkedRead, setNotificationMarkedRead] = useState(false);
  const [quotationDecisionNote, setQuotationDecisionNote] = useState('');
  const [detailTab, setDetailTab] = useState<string>(TAB_OVERVIEW);
  const [localApprovalDetail, setLocalApprovalDetail] = useState<ApprovalDetail | null>(null);
  const [localApprovalLoading, setLocalApprovalLoading] = useState(false);
  const [localApprovalError, setLocalApprovalError] = useState<string | null>(null);

  useEffect(() => {
    setNotificationMarkedRead(Boolean(notificationPreview?.read));
  }, [notificationPreview?.read, notificationPreview?.id]);

  useEffect(() => {
    setQuotationDecisionNote('');
  }, [detailKind, recordId]);

  useEffect(() => {
    setDetailTab(TAB_OVERVIEW);
  }, [detailKind, recordId]);

  const sp = useStaffPortal();
  const {
    token,
    setPortalActiveTab,
    setPortalSelectedModule,
    fetchLogisticsDetail,
    loadRequisitionDetail,
    loadPurchaseOrderDetail,
    loadPurchaseRfqDetail,
    loadSupplierQuotationDetail,
    loadEmployeeDetail,
    loadLeaveBalanceDetail,
    hrCatalog,
    loadHrCatalogDetail,
    clearHrCatalogDetail,
    loadLeaveRequestDetail,
    loadPayslipDetail,
    fetchPartDetail,
    fetchPartInStoreDetail,
    fetchPartExpirationDetail,
    fetchPartConversionDetail,
    fetchPriceCatalogDetail,
    fetchProductDetail,
    loadSupportDetail,
    loadApprovalDetail,
    loadCrmCustomerDetail,
    loadCrmContractDetail,
    loadCrmQuotationDetail,
    loadTradingClientDetail,
    loadTradingClientRequestDetail,
    loadTradingClientQuotationDetail,
    loadTradingSalesOrderDetail,
    loadSupplierDetail,
    loadUnitDetail,
    loadCategoryDetail,
    loadBankMasterDetail,
    loadBankBranchDetail,
    loadMobileOperatorDetail,
    loadApprovals,
    setPartInStoreDetail,
    setPartExpirationDetail,
    setPartConversionDetail,
    setPriceCatalogDetail,
    logisticsDetailFetchSeqRef,
    partDetailFetchSeqRef,
    partInStoreDetailFetchSeqRef,
    partExpirationDetailFetchSeqRef,
    partConversionDetailFetchSeqRef,
    priceCatalogDetailFetchSeqRef,
    productDetailFetchSeqRef,
    logisticsDetail,
    requisitionDetail,
    purchaseOrderDetail,
    purchaseRfqDetail,
    supplierQuotationDetail,
    employeeDetail,
    leaveBalanceDetail,
    leaveDetail,
    payslipDetail,
    approvalDetail,
    partDetail,
    partInStoreDetail,
    partExpirationDetail,
    partConversionDetail,
    priceCatalogDetail,
    productDetail,
    supportDetail,
    crmCustomerDetail,
    crmContractDetail,
    crmQuotationDetail,
    tradingClientDetail,
    tradingClientRequestDetail,
    tradingClientQuotationDetail,
    tradingSalesOrderDetail,
    supplierDetail,
    unitDetail,
    categoryDetail,
    bankMasterDetail,
    bankBranchDetail,
    mobileOperatorDetail,
    moduleLoading,
    moduleError,
    setLogisticsDetail,
    setRequisitionDetail,
    setPurchaseOrderDetail,
    setPurchaseRfqDetail,
    setSupplierQuotationDetail,
    setEmployeeDetail,
    setLeaveBalanceDetail,
    setLeaveDetail,
    setPayslipDetail,
    setPartDetail,
    setProductDetail,
    setSupportDetail,
    setApprovalDetail,
    setCrmCustomerDetail,
    setCrmContractDetail,
    setCrmQuotationDetail,
    setTradingClientDetail,
    setTradingClientRequestDetail,
    setTradingClientQuotationDetail,
    setTradingSalesOrderDetail,
    setSupplierDetail,
    setUnitDetail,
    setCategoryDetail,
    setBankMasterDetail,
    setBankBranchDetail,
    setMobileOperatorDetail,
    setModuleError,
    setModuleLoading,
    markOneNotificationRead,
    loadNotifications,
    onPortalNotify,
    portal,
    canViewMobileRequisitions,
    canViewMobilePurchaseRfqs,
    canViewMobileSupplierQuotations,
  } = sp;

  const openProcurementDetail = useCallback(
    (target: RecordDetailParams) => {
      navigation.navigate('RecordDetail', target);
    },
    [navigation],
  );

  const moduleAccessGate = useMemo(
    () =>
      procurementRecordDetailAccessGate(portal, moduleRoute.trim(), detailKind, {
        canViewPurchaseRfqs: canViewMobilePurchaseRfqs,
        canViewSupplierQuotations: canViewMobileSupplierQuotations,
        canViewRequisitions: canViewMobileRequisitions,
      }),
    [
      portal,
      moduleRoute,
      detailKind,
      canViewMobilePurchaseRfqs,
      canViewMobileSupplierQuotations,
      canViewMobileRequisitions,
    ],
  );

  const financeDetail = useRecordFinanceDetail(detailKind, recordId, token);
  const accountingDetail = useRecordAccountingDetail(detailKind, recordId, token);

  const loadLocalApprovalDetail = useCallback(async () => {
    if (!token || !recordId) {
      return;
    }
    setLocalApprovalLoading(true);
    setLocalApprovalError(null);
    try {
      const res = await getApprovalDetail(token, recordId);
      setLocalApprovalDetail(res.data);
    } catch (error) {
      setLocalApprovalDetail(null);
      const message = error instanceof Error ? error.message : 'Failed to load approval details.';
      setLocalApprovalError(
        /too many attempts/i.test(message)
          ? 'Too many requests. Wait about a minute, then tap Retry.'
          : message,
      );
    } finally {
      setLocalApprovalLoading(false);
    }
  }, [token, recordId]);

  useEffect(() => {
    if (detailKind !== 'approval' || moduleAccessGate !== 'allowed' || !token || !recordId) {
      return;
    }
    void loadLocalApprovalDetail();
  }, [detailKind, moduleAccessGate, token, recordId, loadLocalApprovalDetail]);

  useFocusEffect(
    useCallback(() => {
      setPortalActiveTab('modules');
      setPortalSelectedModule(moduleRoute);
      // Do not clear detail state here: cleanup also runs when this callback's deps
      // change while the screen stays focused, which wiped loaded masters and left
      // only the web-ERP footer. Clearing + reload belongs in the load useEffect.
    }, [moduleRoute, setPortalActiveTab, setPortalSelectedModule]),
  );

  useEffect(() => {
    if (moduleAccessGate === 'pending') {
      return;
    }
    if (moduleAccessGate === 'denied') {
      setModuleLoading(false);
      return;
    }

    setLogisticsDetail(null);
    setRequisitionDetail(null);
    setPurchaseOrderDetail(null);
    setPurchaseRfqDetail(null);
    setSupplierQuotationDetail(null);
    setEmployeeDetail(null);
    setLeaveBalanceDetail(null);
    setLeaveDetail(null);
    setPayslipDetail(null);
    setPartDetail(null);
    setProductDetail(null);
    setSupportDetail(null);
    if (detailKind !== 'approval') {
      setApprovalDetail(null);
    }
    setCrmCustomerDetail(null);
    setCrmContractDetail(null);
    setCrmQuotationDetail(null);
    setTradingClientDetail(null);
    setTradingClientRequestDetail(null);
    setTradingClientQuotationDetail(null);
    setTradingSalesOrderDetail(null);
    setSupplierDetail(null);
    setUnitDetail(null);
    setCategoryDetail(null);
    setBankMasterDetail(null);
    setBankBranchDetail(null);
    setMobileOperatorDetail(null);
    setModuleError(null);

    if (detailKind === 'notification' || detailKind === 'stock_line' || detailKind === 'attendance') {
      setModuleLoading(false);
    }

    if (detailKind === 'portal_web_surface') {
      setModuleLoading(false);
      return;
    }

    if (detailKind === 'logistics') {
      if (!logisticsPath) {
        setModuleError('Missing logistics path for this document.');
        return;
      }
      void fetchLogisticsDetail(recordId, logisticsPath);
      return;
    }
    if (detailKind === 'requisition') {
      void loadRequisitionDetail(recordId);
      return;
    }
    if (detailKind === 'purchase_order') {
      void loadPurchaseOrderDetail(recordId);
      return;
    }
    if (detailKind === 'purchase_rfq') {
      void loadPurchaseRfqDetail(recordId);
      return;
    }
    if (detailKind === 'supplier_quotation') {
      void loadSupplierQuotationDetail(recordId);
      return;
    }
    if (financeDetail.isFinance) {
      return;
    }
    if (accountingDetail.isAccountingDetail) {
      setModuleLoading(false);
      return;
    }
    if (detailKind === 'hr_employee') {
      void loadEmployeeDetail(recordId);
      return;
    }
    if (detailKind === 'hr_leave_balance') {
      void loadLeaveBalanceDetail(recordId);
      return;
    }
    const hrCatalogRoute = hrCatalogRouteForDetailKind(detailKind);
    if (hrCatalogRoute) {
      void loadHrCatalogDetail(hrCatalogRoute, recordId);
      return;
    }
    if (detailKind === 'approval') {
      return;
    }
    if (detailKind === 'leave') {
      void loadLeaveRequestDetail(recordId);
      return;
    }
    if (detailKind === 'payslip') {
      void loadPayslipDetail(recordId);
      return;
    }
    if (detailKind === 'part') {
      void fetchPartDetail(recordId);
      return;
    }
    if (detailKind === 'part_in_store') {
      void fetchPartInStoreDetail(recordId);
      return;
    }
    if (detailKind === 'part_expiration') {
      void fetchPartExpirationDetail(recordId);
      return;
    }
    if (detailKind === 'part_conversion') {
      void fetchPartConversionDetail(recordId);
      return;
    }
    if (detailKind === 'price_catalog') {
      void fetchPriceCatalogDetail(recordId);
      return;
    }
    if (detailKind === 'product') {
      void fetchProductDetail(recordId);
      return;
    }
    if (detailKind === 'support') {
      void loadSupportDetail(recordId);
      return;
    }
    if (detailKind === 'crm_customer') {
      void loadCrmCustomerDetail(recordId);
      return;
    }
    if (detailKind === 'crm_contract') {
      void loadCrmContractDetail(recordId);
      return;
    }
    if (detailKind === 'crm_quotation') {
      void loadCrmQuotationDetail(recordId);
      return;
    }
    if (detailKind === 'trading_client') {
      void loadTradingClientDetail(recordId);
      return;
    }
    if (detailKind === 'trading_client_request') {
      void loadTradingClientRequestDetail(recordId);
      return;
    }
    if (detailKind === 'trading_client_quotation') {
      void loadTradingClientQuotationDetail(recordId);
      return;
    }
    if (detailKind === 'trading_sales_order') {
      void loadTradingSalesOrderDetail(recordId);
      return;
    }
    if (detailKind === 'supplier') {
      void loadSupplierDetail(recordId);
      return;
    }
    if (detailKind === 'master_unit') {
      void loadUnitDetail(recordId);
      return;
    }
    if (detailKind === 'master_category') {
      void loadCategoryDetail(recordId);
      return;
    }
    if (detailKind === 'master_bank') {
      void loadBankMasterDetail(recordId);
      return;
    }
    if (detailKind === 'master_bank_branch') {
      void loadBankBranchDetail(recordId);
      return;
    }
    if (detailKind === 'master_mobile_operator') {
      void loadMobileOperatorDetail(recordId);
      return;
    }
    if (detailKind === 'notification' && !notificationPreview) {
      setModuleError('Open this notification from the list to view its content.');
      return;
    }
    if (detailKind === 'stock_line' && !stockLine) {
      setModuleError('Missing stock line data.');
      return;
    }
    if (detailKind === 'attendance' && !attendancePreview) {
      setModuleError('Missing attendance row data.');
      return;
    }
  }, [
    detailKind,
    recordId,
    logisticsPath,
    notificationPreview,
    stockLine,
    attendancePreview,
    financeDetail.isFinance,
    accountingDetail.isAccountingDetail,
    fetchLogisticsDetail,
    loadRequisitionDetail,
    loadPurchaseOrderDetail,
    loadPurchaseRfqDetail,
    loadSupplierQuotationDetail,
    loadEmployeeDetail,
    loadLeaveBalanceDetail,
    loadHrCatalogDetail,
    loadLeaveRequestDetail,
    loadPayslipDetail,
    fetchPartDetail,
    fetchPartInStoreDetail,
    fetchPartExpirationDetail,
    fetchPartConversionDetail,
    fetchPriceCatalogDetail,
    fetchProductDetail,
    loadSupportDetail,
    loadCrmCustomerDetail,
    loadCrmContractDetail,
    loadCrmQuotationDetail,
    loadTradingClientDetail,
    loadTradingClientRequestDetail,
    loadTradingClientQuotationDetail,
    loadTradingSalesOrderDetail,
    loadSupplierDetail,
    loadUnitDetail,
    loadCategoryDetail,
    loadBankMasterDetail,
    loadBankBranchDetail,
    loadMobileOperatorDetail,
    setLogisticsDetail,
    setRequisitionDetail,
    setPurchaseOrderDetail,
    setPurchaseRfqDetail,
    setSupplierQuotationDetail,
    setEmployeeDetail,
    setLeaveBalanceDetail,
    setLeaveDetail,
    setPayslipDetail,
    setPartDetail,
    setProductDetail,
    setSupportDetail,
    setApprovalDetail,
    setCrmCustomerDetail,
    setCrmContractDetail,
    setCrmQuotationDetail,
    setSupplierDetail,
    setUnitDetail,
    setCategoryDetail,
    setBankMasterDetail,
    setBankBranchDetail,
    setMobileOperatorDetail,
    setModuleError,
    setModuleLoading,
    loadApprovalDetail,
    moduleAccessGate,
  ]);

  const hrCatalogRoute = hrCatalogRouteForDetailKind(detailKind);
  const hrCatalogDetail = hrCatalogRoute ? hrCatalog[hrCatalogRoute].detail : null;

  const approvalDetailEffective = detailKind === 'approval' ? localApprovalDetail : approvalDetail;

  const loadedBody =
    detailKind === 'approval'
      ? Boolean(localApprovalDetail)
      : detailKind === 'portal_web_surface'
        ? Boolean(portalWebPath?.trim())
        : financeDetail.isFinance
          ? financeDetail.loaded
          : accountingDetail.isAccountingDetail
            ? accountingDetail.loaded
            : hasLoadedBody(detailKind, sp, params);
  const detailError =
    detailKind === 'approval'
      ? localApprovalError
      : detailKind === 'portal_web_surface'
        ? portalWebPath?.trim()
          ? null
          : 'Missing web ERP link for this report.'
        : financeDetail.isFinance
          ? financeDetail.error
          : accountingDetail.isAccountingDetail
            ? accountingDetail.error
            : moduleError;
  const detailLoading =
    detailKind === 'approval'
      ? localApprovalLoading
      : detailKind === 'portal_web_surface'
        ? false
        : financeDetail.isFinance
          ? financeDetail.loading
          : accountingDetail.isAccountingDetail
            ? accountingDetail.loading
            : moduleLoading;
  const showLoading = detailLoading && !loadedBody && !detailError;

  const webDocAction = useMemo(() => {
    if (detailKind === 'logistics') return logisticsWebDocumentAction(logisticsPath, recordId);
    if (detailKind === 'approval' && approvalDetailEffective?.id) return approvalWebDocumentAction(approvalDetailEffective.id);
    if (detailKind === 'crm_quotation') return quotationWebPdfUrl(recordId);
    if (detailKind === 'purchase_order') return purchaseOrderWebPdfUrl(recordId);
    return null;
  }, [detailKind, recordId, logisticsPath, approvalDetailEffective?.id]);

  const openWebDocument = useCallback(async () => {
    if (!webDocAction) return;
    const ok = await Linking.canOpenURL(webDocAction.url);
    if (ok) await Linking.openURL(webDocAction.url);
  }, [webDocAction]);

  const activeDetailTabs = useMemo(() => {
    if (!loadedBody || detailError) return null;
    const base = detailTabDefs(detailKind);
    if (!base) return null;
    if (detailKind === 'requisition' && requisitionDetail?.sourcing) {
      const s = requisitionDetail.sourcing;
      const hasSourcing =
        Boolean(s.active_rfq) || (s.rfqs?.length ?? 0) > 0 || (s.quotations?.length ?? 0) > 0 || Boolean(s.awarded_quotation);
      if (hasSourcing) {
        return [...base, { id: TAB_SOURCING, label: 'Sourcing' }];
      }
    }
    return base;
  }, [loadedBody, detailError, detailKind, requisitionDetail?.sourcing]);

  const financeHeroMeta = useMemo((): FinanceHeroMeta | null => {
    if (!financeDetail.isFinance || !financeDetail.loaded) return null;
    if (detailKind === 'finance_customer_invoice' && financeDetail.customerInvoice) {
      return financeCustomerInvoiceHero(financeDetail.customerInvoice);
    }
    if (detailKind === 'finance_proforma_invoice' && financeDetail.proformaInvoice) {
      return financeProformaHero(financeDetail.proformaInvoice);
    }
    if (detailKind === 'finance_payment' && financeDetail.payment) {
      return financePaymentHero(financeDetail.payment);
    }
    if (
      (detailKind === 'finance_payment_voucher' || detailKind === 'finance_petty_cash_request') &&
      financeDetail.paymentVoucher
    ) {
      return financePaymentVoucherHero(financeDetail.paymentVoucher);
    }
    if (detailKind === 'finance_supplier_invoice' && financeDetail.supplierInvoice) {
      return financeSupplierInvoiceHero(financeDetail.supplierInvoice);
    }
    return null;
  }, [detailKind, financeDetail]);

  const headline = (() => {
    if (detailKind === 'portal_web_surface') return portalWebTitle ?? titleHint ?? moduleRoute;
    if (detailKind === 'finance_customer_invoice' && financeDetail.customerInvoice) return financeDetail.customerInvoice.ref;
    if (detailKind === 'finance_proforma_invoice' && financeDetail.proformaInvoice) return financeDetail.proformaInvoice.ref;
    if (detailKind === 'finance_payment' && financeDetail.payment) {
      return financeDetail.payment.invoice_ref ?? financeDetail.payment.ref;
    }
    if (
      (detailKind === 'finance_payment_voucher' || detailKind === 'finance_petty_cash_request') &&
      financeDetail.paymentVoucher
    ) {
      return financeDetail.paymentVoucher.ref;
    }
    if (detailKind === 'finance_supplier_invoice' && financeDetail.supplierInvoice) return financeDetail.supplierInvoice.ref;
    if (detailKind === 'accounting_currency' && accountingDetail.currency) return accountingDetail.currency.code;
    if (detailKind === 'accounting_exchange_rate_week' && accountingDetail.exchangeWeek) {
      return accountingDetail.exchangeWeek.week_start?.trim() || titleHint || recordId;
    }
    if (detailKind === 'accounting_supplier_wht_type' && accountingDetail.whtType) return accountingDetail.whtType.name;
    if (detailKind === 'accounting_period' && accountingDetail.period) {
      const p = accountingDetail.period;
      return `${p.year}-${String(p.month).padStart(2, '0')}`;
    }
    if (detailKind === 'accounting_account' && accountingDetail.account) return accountingDetail.account.code;
    if (detailKind === 'accounting_journal_entry' && accountingDetail.journal) return accountingDetail.journal.reference;
    if (detailKind === 'accounting_fixed_asset' && accountingDetail.fixedAsset) return accountingDetail.fixedAsset.asset_code;
    if (detailKind === 'accounting_depreciation_run' && accountingDetail.depreciationRun) {
      return accountingDetail.depreciationRun.run_date?.trim() || titleHint || recordId;
    }
    if (detailKind === 'accounting_bank_statement' && accountingDetail.bankStatement) return accountingDetail.bankStatement.bank_name;
    if (detailKind === 'accounting_cash_flow_map' && accountingDetail.cashFlowMap) return titleHint || 'Cash flow mapping';
    if (titleHint) return titleHint;
    if (detailKind === 'logistics' && logisticsDetail) return logisticsDetail.ref;
    if (detailKind === 'requisition' && requisitionDetail) return requisitionDetail.ref;
    if (detailKind === 'purchase_order' && purchaseOrderDetail) return purchaseOrderDetail.ref;
    if (detailKind === 'purchase_rfq' && purchaseRfqDetail) return purchaseRfqDetail.ref;
    if (detailKind === 'supplier_quotation' && supplierQuotationDetail) return supplierQuotationDetail.ref;
    if (detailKind === 'hr_employee' && employeeDetail) return employeeDetail.employee_code || employeeDetail.name;
    if (detailKind === 'hr_leave_balance' && leaveBalanceDetail) return leaveBalanceDetail.leave_type_name || leaveBalanceDetail.leave_type_id;
    if (detailKind === 'hr_department' && hrCatalogDetail && 'name' in hrCatalogDetail) return hrCatalogDetail.name;
    if (detailKind === 'hr_position' && hrCatalogDetail && 'title' in hrCatalogDetail) return hrCatalogDetail.title;
    if (detailKind === 'hr_job_grade' && hrCatalogDetail && 'name' in hrCatalogDetail) return hrCatalogDetail.name;
    if (detailKind === 'hr_leave_type' && hrCatalogDetail && 'name' in hrCatalogDetail) return hrCatalogDetail.name;
    if (detailKind === 'hr_payroll_run' && hrCatalogDetail && 'ref' in hrCatalogDetail) return hrCatalogDetail.ref;
    if (detailKind === 'payslip' && payslipDetail) {
      const ps = payslipDetail.period_start ?? '';
      const pe = payslipDetail.period_end ?? '';
      return ps && pe ? `${ps} → ${pe}` : titleHint || recordId;
    }
    if (detailKind === 'approval' && approvalDetailEffective) return approvalDetailEffective.ref;
    if (detailKind === 'leave' && leaveDetail) return leaveDetail.id;
    if (detailKind === 'part' && partDetail) return partDetail.code;
    if (detailKind === 'part_in_store' && partInStoreDetail) return partInStoreDetail.code;
    if (detailKind === 'part_expiration' && partExpirationDetail) {
      return partExpirationDetail.batch_number ?? partExpirationDetail.receipt_no ?? recordId;
    }
    if (detailKind === 'part_conversion' && partConversionDetail) return partConversionDetail.part_code;
    if (detailKind === 'price_catalog' && priceCatalogDetail) return priceCatalogDetail.part_code;
    if (detailKind === 'product' && productDetail) return productDetail.code;
    if (detailKind === 'support' && supportDetail) return supportDetail.ticket_number;
    if (detailKind === 'notification' && notificationPreview) return notificationPreview.title;
    if (detailKind === 'stock_line' && stockLine) return stockLine.code;
    if (detailKind === 'attendance' && attendancePreview) return attendancePreview.date ?? recordId;
    if (detailKind === 'crm_customer' && crmCustomerDetail) return crmCustomerDetail.name || crmCustomerDetail.code;
    if (detailKind === 'crm_contract' && crmContractDetail) return crmContractDetail.ref;
    if (detailKind === 'crm_quotation' && crmQuotationDetail) return crmQuotationDetail.ref;
    if (detailKind === 'trading_client' && tradingClientDetail) return tradingClientDetail.name || tradingClientDetail.code;
    if (detailKind === 'trading_client_request' && tradingClientRequestDetail) return tradingClientRequestDetail.ref;
    if (detailKind === 'trading_client_quotation' && tradingClientQuotationDetail) return tradingClientQuotationDetail.ref;
    if (detailKind === 'trading_sales_order' && tradingSalesOrderDetail) return tradingSalesOrderDetail.ref;
    if (detailKind === 'supplier' && supplierDetail) return supplierDetail.name || supplierDetail.code;
    if (detailKind === 'master_unit' && unitDetail) return unitDetail.uom;
    if (detailKind === 'master_category' && categoryDetail) return categoryDetail.name;
    if (detailKind === 'master_bank' && bankMasterDetail) return bankMasterDetail.bank_name;
    if (detailKind === 'master_bank_branch' && bankBranchDetail) return bankBranchDetail.branch_name;
    if (detailKind === 'master_mobile_operator' && mobileOperatorDetail) return mobileOperatorDetail.name;
    return recordId;
  })();

  const openWebRoot = async () => {
    const url = webErpBaseUrl();
    const supported = await Linking.canOpenURL(url);
    if (supported) await Linking.openURL(url);
  };

  const onRetry = () => {
    setModuleError(null);
    if (detailKind === 'logistics' && logisticsPath) void fetchLogisticsDetail(recordId, logisticsPath);
    else if (detailKind === 'requisition') void loadRequisitionDetail(recordId);
    else if (detailKind === 'purchase_order') void loadPurchaseOrderDetail(recordId);
    else if (detailKind === 'purchase_rfq') void loadPurchaseRfqDetail(recordId);
    else if (detailKind === 'supplier_quotation') void loadSupplierQuotationDetail(recordId);
    else if (financeDetail.isFinance) void financeDetail.reload();
    else if (accountingDetail.isAccountingDetail) void accountingDetail.reload();
    else if (detailKind === 'hr_employee') void loadEmployeeDetail(recordId);
    else if (detailKind === 'hr_leave_balance') void loadLeaveBalanceDetail(recordId);
    else if (hrCatalogRoute) void loadHrCatalogDetail(hrCatalogRoute, recordId);
    else if (detailKind === 'approval') void loadLocalApprovalDetail();
    else if (detailKind === 'leave') void loadLeaveRequestDetail(recordId);
    else if (detailKind === 'payslip') void loadPayslipDetail(recordId);
    else if (detailKind === 'part') void fetchPartDetail(recordId);
    else if (detailKind === 'part_in_store') void fetchPartInStoreDetail(recordId);
    else if (detailKind === 'part_expiration') void fetchPartExpirationDetail(recordId);
    else if (detailKind === 'part_conversion') void fetchPartConversionDetail(recordId);
    else if (detailKind === 'price_catalog') void fetchPriceCatalogDetail(recordId);
    else if (detailKind === 'product') void fetchProductDetail(recordId);
    else if (detailKind === 'support') void loadSupportDetail(recordId);
    else if (detailKind === 'crm_customer') void loadCrmCustomerDetail(recordId);
    else if (detailKind === 'crm_contract') void loadCrmContractDetail(recordId);
    else if (detailKind === 'crm_quotation') void loadCrmQuotationDetail(recordId);
    else if (detailKind === 'trading_client') void loadTradingClientDetail(recordId);
    else if (detailKind === 'trading_client_request') void loadTradingClientRequestDetail(recordId);
    else if (detailKind === 'trading_client_quotation') void loadTradingClientQuotationDetail(recordId);
    else if (detailKind === 'trading_sales_order') void loadTradingSalesOrderDetail(recordId);
    else if (detailKind === 'supplier') void loadSupplierDetail(recordId);
    else if (detailKind === 'master_unit') void loadUnitDetail(recordId);
    else if (detailKind === 'master_category') void loadCategoryDetail(recordId);
    else if (detailKind === 'master_bank') void loadBankMasterDetail(recordId);
    else if (detailKind === 'master_bank_branch') void loadBankBranchDetail(recordId);
    else if (detailKind === 'master_mobile_operator') void loadMobileOperatorDetail(recordId);
  };

  const markRead = async () => {
    if (!notificationPreview || notificationPreview.read || notificationMarkedRead) return;
    try {
      await markOneNotificationRead(notificationPreview.id);
      setNotificationMarkedRead(true);
      await loadNotifications(1);
    } catch {
      /* surface via portal toast elsewhere if needed */
    }
  };

  const runQuotationDecision = async (approved: boolean) => {
    if (!crmQuotationDetail?.can_approve) return;
    const id = crmQuotationDetail.approval_composite_id;
    const note = quotationDecisionNote.trim() || undefined;
    setModuleLoading(true);
    setModuleError(null);
    try {
      if (approved) {
        await approveItem(token, id, note);
      } else {
        await rejectItem(token, id, note);
      }
      setQuotationDecisionNote('');
      await loadCrmQuotationDetail(recordId);
      await loadApprovals(1, { force: true });
    } catch (error) {
      setModuleError(error instanceof Error ? error.message : 'Failed to update quotation.');
    } finally {
      setModuleLoading(false);
    }
  };

  const confirmQuotationApprove = () => {
    if (!crmQuotationDetail?.can_approve) return;
    Alert.alert('Approve quotation', 'Mark this quotation as approved?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Approve', onPress: () => void runQuotationDecision(true) },
    ]);
  };

  const confirmQuotationReject = () => {
    if (!crmQuotationDetail?.can_approve) return;
    Alert.alert('Reject quotation', 'Mark this quotation as rejected?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Reject', style: 'destructive', onPress: () => void runQuotationDecision(false) },
    ]);
  };

  const showHero =
    !detailError &&
    !showLoading &&
    (loadedBody ||
      (financeDetail.isFinance && financeDetail.loaded) ||
      (accountingDetail.isAccountingDetail && accountingDetail.loaded));

  const heroStatusLabel =
    detailKind === 'logistics' && logisticsDetail
      ? logisticsDetail.status_label
      : detailKind === 'requisition' && requisitionDetail
        ? requisitionDetail.status_label
        : detailKind === 'purchase_order' && purchaseOrderDetail
          ? purchaseOrderDetail.status_label
          : detailKind === 'purchase_rfq' && purchaseRfqDetail
            ? purchaseRfqDetail.status_label
            : detailKind === 'supplier_quotation' && supplierQuotationDetail
              ? supplierQuotationDetail.status_label
              : detailKind === 'finance_customer_invoice' && financeDetail.customerInvoice
            ? financeDetail.customerInvoice.status_label
            : detailKind === 'finance_proforma_invoice' && financeDetail.proformaInvoice
              ? financeDetail.proformaInvoice.status_label
              : detailKind === 'finance_payment' && financeDetail.payment
                ? financeDetail.payment.status_label
                : (detailKind === 'finance_payment_voucher' || detailKind === 'finance_petty_cash_request') &&
                    financeDetail.paymentVoucher
                  ? financeDetail.paymentVoucher.status_label
                  : detailKind === 'finance_supplier_invoice' && financeDetail.supplierInvoice
                    ? financeDetail.supplierInvoice.status_label
                    : detailKind === 'accounting_currency' && accountingDetail.currency
                      ? accountingDetail.currency.is_active
                        ? 'Active'
                        : 'Inactive'
                      : detailKind === 'accounting_exchange_rate_week' && accountingDetail.exchangeWeek
                        ? accountingDetail.exchangeWeek.source || '—'
                        : detailKind === 'accounting_supplier_wht_type' && accountingDetail.whtType
                          ? accountingDetail.whtType.is_active
                            ? 'Active'
                            : 'Inactive'
                          : detailKind === 'accounting_period' && accountingDetail.period
                            ? accountingDetail.period.status
                            : detailKind === 'accounting_account' && accountingDetail.account
                              ? accountingDetail.account.is_active
                                ? 'Active'
                                : 'Inactive'
                              : detailKind === 'accounting_journal_entry' && accountingDetail.journal
                                ? accountingDetail.journal.status
                                : detailKind === 'accounting_fixed_asset' && accountingDetail.fixedAsset
                                  ? accountingDetail.fixedAsset.status
                                  : detailKind === 'accounting_depreciation_run' && accountingDetail.depreciationRun
                                    ? accountingDetail.depreciationRun.status
                                    : detailKind === 'accounting_bank_statement' && accountingDetail.bankStatement
                                      ? accountingDetail.bankStatement.source || 'Statement'
                                      : detailKind === 'accounting_cash_flow_map' && accountingDetail.cashFlowMap
                                        ? 'Configured'
                    : detailKind === 'hr_employee' && employeeDetail
                      ? employeeDetail.status
                      : detailKind === 'hr_leave_balance' && leaveBalanceDetail
                        ? leaveBalanceDetail.status ?? 'active'
                        : hrCatalogRoute && hrCatalogDetail && 'status' in hrCatalogDetail
                          ? String(hrCatalogDetail.status)
                          : hrCatalogRoute && hrCatalogDetail && 'status_label' in hrCatalogDetail
                            ? String(hrCatalogDetail.status_label)
                            : detailKind === 'approval' && approvalDetailEffective
                          ? formatWorkflowStatus(approvalDetailEffective.status)
          : detailKind === 'leave' && leaveDetail
            ? formatWorkflowStatus(leaveDetail.status)
            : detailKind === 'crm_customer' && crmCustomerDetail
              ? crmCustomerDetail.status
              : detailKind === 'crm_contract' && crmContractDetail
                ? crmContractDetail.status
                : detailKind === 'crm_quotation' && crmQuotationDetail
                  ? crmQuotationDetail.status_label
                  : detailKind === 'trading_client' && tradingClientDetail
                    ? tradingClientDetail.status
                    : detailKind === 'trading_client_request' && tradingClientRequestDetail
                      ? tradingClientRequestDetail.status_label
                      : detailKind === 'trading_client_quotation' && tradingClientQuotationDetail
                        ? tradingClientQuotationDetail.status_label
                        : detailKind === 'trading_sales_order' && tradingSalesOrderDetail
                          ? tradingSalesOrderDetail.status_label
                  : detailKind === 'supplier' && supplierDetail
                    ? supplierDetail.status
                    : detailKind === 'master_unit' && unitDetail
                      ? unitDetail.status
                      : detailKind === 'master_category' && categoryDetail
                        ? categoryDetail.status
                        : detailKind === 'master_bank' && bankMasterDetail
                          ? bankMasterDetail.status
                          : detailKind === 'master_bank_branch' && bankBranchDetail
                            ? bankBranchDetail.status
                            : detailKind === 'master_mobile_operator' && mobileOperatorDetail
                              ? mobileOperatorDetail.status
                              : '—';

  if (moduleAccessGate === 'pending') {
    return (
      <View style={{ flex: 1, backgroundColor: colors.pageBg }}>
        <TopBar
          title={moduleRoute}
          left={
            <TopBarIconButton name="arrow-back" onPress={() => navigation.goBack()} />
          }
        />
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24 }}>
          <ActivityIndicator color={colors.accentTeal} size="large" />
          <Text style={{ ...outfit('regular', 14), color: colors.textSecondary, marginTop: 14, textAlign: 'center' }}>Checking access…</Text>
        </View>
      </View>
    );
  }

  if (moduleAccessGate === 'denied') {
    return (
      <View style={{ flex: 1, backgroundColor: colors.pageBg }}>
        <TopBar
          title={moduleRoute}
          left={
            <TopBarIconButton name="arrow-back" onPress={() => navigation.goBack()} />
          }
        />
        <View style={{ padding: 20 }}>
          <Text style={{ ...outfit('medium', 16), color: colors.textPrimary }}>No access</Text>
          <Text style={{ ...outfit('regular', 14), color: colors.textSecondary, marginTop: 10 }}>
            You do not have permission to open this record in the mobile portal.
          </Text>
          <Pressable
            onPress={() => navigation.goBack()}
            style={{ marginTop: 20, paddingVertical: 14, borderRadius: 12, backgroundColor: colors.primaryNavy, alignItems: 'center' }}
          >
            <Text style={{ ...outfit('medium', 14), color: '#fff' }}>Go back</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.pageBg }}>
      <TopBar
        title={moduleRoute}
        left={
          <TopBarIconButton name="arrow-back" onPress={() => navigation.goBack()} />
        }
        right={
          webDocAction ? (
            <TopBarIconButton
              name={webDocAction.isPdf ? 'document-text-outline' : 'print-outline'}
              onPress={() => void openWebDocument()}
            />
          ) : undefined
        }
      />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120 }}>
        {detailKind === 'portal_web_surface' && portalWebPath?.trim() ? (
          <WebPortalSurfacePanel
            title={portalWebTitle ?? moduleRoute}
            description={portalWebDescription}
            webPath={portalWebPath.trim()}
          />
        ) : null}

        {showHero ? (
          <View
            style={{
              marginHorizontal: -16,
              marginTop: -16,
              backgroundColor: colors.primaryNavy,
              paddingHorizontal: 16,
              paddingVertical: 20,
              marginBottom: 12,
            }}
          >
            <Text style={{ ...outfit('medium', 10), color: 'rgba(255,255,255,0.55)', letterSpacing: 1.2 }}>
              {financeHeroMeta
                ? detailKind === 'finance_customer_invoice'
                  ? 'CUSTOMER INVOICE'
                  : detailKind === 'finance_proforma_invoice'
                    ? 'PROFORMA'
                    : detailKind === 'finance_payment'
                      ? 'PAYMENT'
                      : detailKind === 'finance_payment_voucher'
                        ? 'PAYMENT VOUCHER'
                        : detailKind === 'finance_petty_cash_request'
                          ? 'PETTY CASH'
                        : 'SUPPLIER INVOICE'
                : accountingDetail.isAccountingDetail && accountingDetail.loaded
                  ? 'ACCOUNTING'
                  : 'RECORD'}
            </Text>
            <Text style={{ ...outfit('medium', 20), color: '#fff', marginTop: 8 }} numberOfLines={3}>
              {headline}
            </Text>
            {financeHeroMeta?.subtitle ? (
              <Text
                style={{ ...outfit('regular', 14), color: 'rgba(255,255,255,0.88)', marginTop: 6 }}
                numberOfLines={2}
              >
                {financeHeroMeta.subtitle}
              </Text>
            ) : null}
            {financeHeroMeta?.amount && financeHeroMeta.amount !== '—' ? (
              <Text style={{ ...outfit('medium', 26), color: '#fff', marginTop: 12, letterSpacing: 0.2 }}>
                {financeHeroMeta.amount}
              </Text>
            ) : null}
            {financeHeroMeta?.meta ? (
              <Text style={{ ...outfit('regular', 12), color: 'rgba(255,255,255,0.6)', marginTop: 6 }}>
                {financeHeroMeta.meta}
              </Text>
            ) : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 12 }}>
              <StatusBadge label={heroStatusLabel} />
            </View>
          </View>
        ) : (
          <>
            <Text style={{ ...outfit('medium', 18), color: colors.textPrimary }}>{headline}</Text>
            <Text style={{ ...outfit('regular', 12), color: colors.textMuted, marginTop: 4 }}>Record details</Text>
          </>
        )}

        {showLoading ? (
          <View style={{ marginTop: 24, alignItems: 'center' }}>
            <ActivityIndicator color={colors.accentTeal} />
            <Text style={{ ...outfit('regular', 13), color: colors.textSecondary, marginTop: 10 }}>Loading details…</Text>
          </View>
        ) : null}

        {detailError ? (
          <View style={[styles.emptyStateCard, { marginTop: 16 }]}>
            <Text style={styles.emptyStateTitle}>Could not load</Text>
            <Text style={styles.emptyStateText}>{detailError}</Text>
            {financeDetail.isFinance ||
            accountingDetail.isAccountingDetail ||
            detailKind === 'logistics' ||
            detailKind === 'requisition' ||
            detailKind === 'purchase_order' ||
            detailKind === 'purchase_rfq' ||
            detailKind === 'supplier_quotation' ||
            detailKind === 'approval' ||
            detailKind === 'leave' ||
            detailKind === 'part' ||
            detailKind === 'part_in_store' ||
            detailKind === 'part_expiration' ||
            detailKind === 'part_conversion' ||
            detailKind === 'price_catalog' ||
            detailKind === 'product' ||
            detailKind === 'support' ||
            detailKind === 'crm_customer' ||
            detailKind === 'crm_contract' ||
            detailKind === 'crm_quotation' ||
            detailKind === 'trading_client' ||
            detailKind === 'trading_client_request' ||
            detailKind === 'trading_client_quotation' ||
            detailKind === 'trading_sales_order' ||
            detailKind === 'supplier' ||
            detailKind === 'master_unit' ||
            detailKind === 'master_category' ||
            detailKind === 'master_bank' ||
            detailKind === 'master_bank_branch' ||
            detailKind === 'master_mobile_operator' ? (
              <Pressable style={styles.detailsButton} onPress={onRetry}>
                <Text style={styles.detailsButtonText}>Retry</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {detailKind === 'logistics' && logisticsDetail ? (
          <View style={{ marginTop: 8 }}>
            {logisticsPath === 'inventory/delivery-notes' ? (
              <Pressable
                style={[styles.detailsButton, { marginBottom: 12 }]}
                onPress={() =>
                  navigation.navigate('DeliveryNoteLines', { deliveryNoteId: recordId })
                }
              >
                <Text style={styles.detailsButtonText}>Open delivery note workspace</Text>
              </Pressable>
            ) : null}
            {logisticsPath === 'inventory/non-po-receipts' ? (
              <Pressable
                style={[styles.detailsButton, { marginBottom: 12 }]}
                onPress={() => navigation.navigate('NonPoReceiptWorkspace', { receiptId: recordId })}
              >
                <Text style={styles.detailsButtonText}>Open non-PO receipt workspace</Text>
              </Pressable>
            ) : null}
            {logisticsPath === 'inventory/po-receipts' ? (
              <Pressable
                style={[styles.detailsButton, { marginBottom: 12 }]}
                onPress={() => navigation.navigate('PoReceiptWorkspace', { receiptId: recordId })}
              >
                <Text style={styles.detailsButtonText}>Open PO receipt workspace</Text>
              </Pressable>
            ) : null}
            {logisticsPath === 'inventory/supplier-returns' ? (
              <Pressable
                style={[styles.detailsButton, { marginBottom: 12 }]}
                onPress={() => navigation.navigate('SupplierReturnWorkspace', { supplierReturnId: recordId })}
              >
                <Text style={styles.detailsButtonText}>Open supplier return workspace</Text>
              </Pressable>
            ) : null}
            {logisticsPath === 'inventory/pick-tickets' ? (
              <Pressable
                style={[styles.detailsButton, { marginBottom: 12 }]}
                onPress={() => navigation.navigate('PickTicketWorkspace', { pickTicketId: recordId })}
              >
                <Text style={styles.detailsButtonText}>Open pick ticket workspace</Text>
              </Pressable>
            ) : null}
            {logisticsPath === 'inventory/movements/kitchen-to-store' ||
            logisticsPath === 'inventory/movements/store-to-kitchen' ? (
              <Pressable
                style={[styles.detailsButton, { marginBottom: 12 }]}
                onPress={() => {
                  const docKind =
                    logisticsPath === 'inventory/movements/kitchen-to-store'
                      ? ('kitchen_to_store' as const)
                      : ('store_to_kitchen' as const);
                  const ctxParts = (logisticsDetail.context ?? '').split('→').map((s) => s.trim());
                  const stockName =
                    docKind === 'kitchen_to_store' ? ctxParts[0] ?? '' : ctxParts[1] ?? ctxParts[0] ?? '';
                  navigation.navigate('StoreMovementLines', {
                    issueId: recordId,
                    docKind,
                    stockStoreName: stockStoreName?.trim() || stockName,
                    readOnly: logisticsDetail.status !== '0',
                    initialTab: 'overview',
                  });
                }}
              >
                <Text style={styles.detailsButtonText}>Open store movement workspace</Text>
              </Pressable>
            ) : null}
            {activeDetailTabs ? <DetailTabBar tabs={activeDetailTabs} active={detailTab} onChange={setDetailTab} /> : null}
            {(!activeDetailTabs || detailTab === TAB_OVERVIEW) ? (
              <>
                <Text style={{ ...outfit('medium', 14), color: colors.textPrimary }}>Document</Text>
                <Text style={[styles.meta, { marginTop: 8 }]}>Ref: {logisticsDetail.ref}</Text>
                <Text style={styles.meta}>Status: {logisticsDetail.status_label}</Text>
                <Text style={styles.meta}>Date: {logisticsDetail.document_date ?? '—'}</Text>
                {logisticsDetail.context ? <Text style={styles.meta}>{logisticsDetail.context}</Text> : null}
                {logisticsDetail.total_amount != null || logisticsDetail.total_amount_reporting != null ? (
                  <Text style={styles.meta}>
                    Total: {fmtMoney(logisticsDetail.total_amount, logisticsDetail.base_currency)}
                    {logisticsDetail.total_amount_reporting != null
                      ? ` · Reporting: ${fmtMoney(logisticsDetail.total_amount_reporting, logisticsDetail.reporting_currency)}`
                      : ''}
                  </Text>
                ) : null}
                {logisticsDetail.expiration_summary ? (
                  <Text style={styles.meta}>
                    Lot / expiry: {logisticsDetail.expiration_summary.allocated_qty.toFixed(2)} of{' '}
                    {logisticsDetail.expiration_summary.received_qty.toFixed(2)} allocated
                    {logisticsDetail.expiration_summary.complete ? ' (complete)' : ` · ${logisticsDetail.expiration_summary.remaining_qty.toFixed(2)} remaining`}
                  </Text>
                ) : null}
              </>
            ) : null}
            {(!activeDetailTabs || detailTab === TAB_LINES) ? (
              <>
                <Text style={{ ...outfit('medium', 14), color: colors.textPrimary }}>Line items</Text>
                {logisticsDetail.lines.length === 0 ? (
                  <Text style={[styles.emptyStateText, { marginTop: 8 }]}>No line items.</Text>
                ) : (
                  logisticsDetail.lines.map((line) => (
                    <View key={line.id} style={styles.approvalLineRow}>
                      <Text style={styles.approvalType}>{line.item}</Text>
                      <Text style={styles.approvalOwner}>
                        {typeof line.quantity === 'number' ? line.quantity.toFixed(2) : line.quantity} {line.unit || ''}
                        {line.note ? ` · ${line.note}` : ''}
                        {line.line_amount != null ? ` · ${fmtMoney(line.line_amount, logisticsDetail.base_currency)}` : ''}
                        {line.line_amount_reporting != null
                          ? ` · Rpt ${fmtMoney(line.line_amount_reporting, logisticsDetail.reporting_currency)}`
                          : ''}
                        {line.pax != null && line.pax > 0 ? ` · Pax ${line.pax}` : ''}
                        {line.expiration_complete === true
                          ? ' · Lots OK'
                          : line.expiration_remaining_qty != null && line.expiration_remaining_qty > 0.00001
                            ? ` · Lots: ${(line.expiration_allocated_qty ?? 0).toFixed(2)}/${line.quantity.toFixed(2)}`
                            : null}
                      </Text>
                    </View>
                  ))
                )}
              </>
            ) : null}
          </View>
        ) : null}

        {detailKind === 'requisition' && requisitionDetail ? (
          <View style={{ marginTop: 8 }}>
            {activeDetailTabs ? <DetailTabBar tabs={activeDetailTabs} active={detailTab} onChange={setDetailTab} /> : null}
            {(!activeDetailTabs || detailTab === TAB_OVERVIEW) ? (
              <>
                <Text style={{ ...outfit('medium', 14), color: colors.textPrimary }}>Requisition</Text>
                <Text style={[styles.meta, { marginTop: 8 }]}>Ref: {requisitionDetail.ref}</Text>
                <Text style={styles.meta}>Status: {requisitionDetail.status_label}</Text>
                <Text style={styles.meta}>Requested: {requisitionDetail.requested_date ?? '—'}</Text>
                <Text style={styles.meta}>Comment: {requisitionDetail.approval_comment ?? '—'}</Text>
                {requisitionDetail.editable &&
                canCrudOrLegacy(portal, 'requisitions', 'update', ['erp.user.requisitions']) ? (
                  <Pressable
                    style={[styles.detailsButton, { marginTop: 14 }]}
                    onPress={() =>
                      navigation.navigate('RequisitionWorkspace', {
                        requisitionId: recordId,
                        initialTab: requisitionDetail.lines.length > 0 ? 'lines' : 'overview',
                      })
                    }
                  >
                    <Text style={styles.detailsButtonText}>Edit on mobile</Text>
                  </Pressable>
                ) : null}
              </>
            ) : null}
            {(!activeDetailTabs || detailTab === TAB_LINES) ? (
              <>
                <Text style={{ ...outfit('medium', 14), color: colors.textPrimary }}>Line items</Text>
                {requisitionDetail.lines.length === 0 ? (
                  <Text style={[styles.emptyStateText, { marginTop: 8 }]}>No line items.</Text>
                ) : (
                  requisitionDetail.lines.map((line) => (
                    <View key={line.id} style={styles.approvalLineRow}>
                      <Text style={styles.approvalType}>{line.item}</Text>
                      <Text style={styles.approvalOwner}>
                        {line.quantity} {line.unit || ''} {line.category ? `· ${line.category}` : ''}
                      </Text>
                    </View>
                  ))
                )}
              </>
            ) : null}
            {(!activeDetailTabs || detailTab === TAB_SOURCING) && requisitionDetail.sourcing ? (
              <>
                <Text style={{ ...outfit('medium', 14), color: colors.textPrimary }}>Procurement sourcing</Text>
                <Text style={[styles.meta, { marginTop: 8 }]}>
                  Read-only snapshot from the web ERP. Manage RFQs and quotations on the web.
                </Text>
                {requisitionDetail.sourcing.active_rfq ? (
                  <Pressable
                    style={{ marginTop: 8 }}
                    onPress={() =>
                      openProcurementDetail({
                        moduleRoute: 'Purchase RFQs',
                        detailKind: 'purchase_rfq',
                        recordId: requisitionDetail.sourcing!.active_rfq!.id,
                        titleHint: requisitionDetail.sourcing!.active_rfq!.rfq_no,
                      })
                    }
                  >
                    <Text style={[styles.meta, { color: colors.accentTeal }]}>
                      Active RFQ: {requisitionDetail.sourcing.active_rfq.rfq_no} ·{' '}
                      {requisitionDetail.sourcing.active_rfq.status_label}
                      {requisitionDetail.sourcing.active_rfq.sent_at
                        ? ` · Sent ${requisitionDetail.sourcing.active_rfq.sent_at}`
                        : ''}
                      {' · View'}
                    </Text>
                  </Pressable>
                ) : null}
                {requisitionDetail.sourcing.awarded_quotation ? (
                  <Text style={styles.meta}>
                    Awarded: {requisitionDetail.sourcing.awarded_quotation.supplier || '—'}
                    {requisitionDetail.sourcing.awarded_quotation.quotation_ref
                      ? ` · ${requisitionDetail.sourcing.awarded_quotation.quotation_ref}`
                      : ''}
                    {' · '}
                    {fmtMoney(requisitionDetail.sourcing.awarded_quotation.total)}
                  </Text>
                ) : null}
                {requisitionDetail.sourcing.rfqs.length > 0 ? (
                  <>
                    <Text style={{ ...outfit('medium', 13), color: colors.textMuted, marginTop: 14, marginBottom: 6 }}>
                      RFQs
                    </Text>
                    {requisitionDetail.sourcing.rfqs.map((rfq) => (
                      <Pressable
                        key={rfq.id}
                        style={styles.approvalLineRow}
                        onPress={() =>
                          openProcurementDetail({
                            moduleRoute: 'Purchase RFQs',
                            detailKind: 'purchase_rfq',
                            recordId: rfq.id,
                            titleHint: rfq.rfq_no,
                          })
                        }
                      >
                        <Text style={styles.approvalType}>{rfq.rfq_no}</Text>
                        <Text style={styles.approvalOwner}>
                          {rfq.status_label}
                          {rfq.sent_at ? ` · Sent ${rfq.sent_at}` : ''}
                          {rfq.is_active ? ' · Active' : ''}
                          {' · View'}
                        </Text>
                      </Pressable>
                    ))}
                  </>
                ) : null}
                {requisitionDetail.sourcing.quotations.length > 0 ? (
                  <>
                    <Text style={{ ...outfit('medium', 13), color: colors.textMuted, marginTop: 14, marginBottom: 6 }}>
                      Supplier quotations
                    </Text>
                    {requisitionDetail.sourcing.quotations.map((q) => (
                      <Pressable
                        key={q.id}
                        style={styles.approvalLineRow}
                        onPress={() =>
                          openProcurementDetail({
                            moduleRoute: 'Supplier quotations',
                            detailKind: 'supplier_quotation',
                            recordId: q.id,
                            titleHint: q.quotation_ref || q.supplier,
                          })
                        }
                      >
                        <Text style={styles.approvalType}>{q.supplier || '—'}</Text>
                        <Text style={styles.approvalOwner}>
                          {q.quotation_ref || '—'} · {q.status_label} · {fmtMoney(q.total)}
                          {q.rfq_no ? ` · RFQ ${q.rfq_no}` : ''}
                          {' · View'}
                        </Text>
                      </Pressable>
                    ))}
                  </>
                ) : (
                  <Text style={[styles.emptyStateText, { marginTop: 8 }]}>No supplier quotations yet.</Text>
                )}
              </>
            ) : null}
          </View>
        ) : null}

        {detailKind === 'purchase_order' && purchaseOrderDetail ? (
          <View style={{ marginTop: 8 }}>
            {activeDetailTabs ? <DetailTabBar tabs={activeDetailTabs} active={detailTab} onChange={setDetailTab} /> : null}
            {(!activeDetailTabs || detailTab === TAB_OVERVIEW) ? (
              <>
                <Text style={{ ...outfit('medium', 14), color: colors.textPrimary }}>Purchase order</Text>
                <Text style={[styles.meta, { marginTop: 8 }]}>Ref: {purchaseOrderDetail.ref}</Text>
                <Text style={styles.meta}>Supplier: {purchaseOrderDetail.supplier_name || '—'}</Text>
                <Text style={styles.meta}>Status: {purchaseOrderDetail.status_label}</Text>
                <Text style={styles.meta}>Order date: {purchaseOrderDetail.order_date ?? '—'}</Text>
                <Text style={styles.meta}>Due: {purchaseOrderDetail.order_due_date ?? '—'}</Text>
                {purchaseOrderDetail.requisition_ref?.trim() ? (
                  <Text style={styles.meta}>Requisition: {purchaseOrderDetail.requisition_ref}</Text>
                ) : null}
                {purchaseOrderDetail.approved_date ? (
                  <Text style={styles.meta}>Approved: {purchaseOrderDetail.approved_date}</Text>
                ) : null}
                {purchaseOrderDetail.description?.trim() ? (
                  <Text style={[styles.moduleBody, { marginTop: 10 }]}>{purchaseOrderDetail.description.trim()}</Text>
                ) : null}
                <View
                  style={{
                    marginTop: 16,
                    borderRadius: 12,
                    borderWidth: 0.5,
                    borderColor: colors.borderSubtle,
                    backgroundColor: colors.surface,
                    overflow: 'hidden',
                  }}
                >
                  <Text
                    style={{
                      ...outfit('medium', 11),
                      color: colors.textMuted,
                      letterSpacing: 0.6,
                      textTransform: 'uppercase',
                      paddingHorizontal: 14,
                      paddingTop: 12,
                      paddingBottom: 4,
                    }}
                  >
                    Totals
                  </Text>
                  <View
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      paddingVertical: 10,
                      paddingHorizontal: 14,
                      borderTopWidth: 0.5,
                      borderTopColor: colors.borderSubtle,
                    }}
                  >
                    <Text style={{ ...outfit('regular', 13), color: colors.textSecondary }}>Subtotal (excl. VAT)</Text>
                    <Text style={{ ...outfit('medium', 13), color: colors.textPrimary }}>
                      {formatQuotationMoney(purchaseOrderDetail.total_excl_vat)}
                    </Text>
                  </View>
                  <View
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      paddingVertical: 10,
                      paddingHorizontal: 14,
                      borderTopWidth: 0.5,
                      borderTopColor: colors.borderSubtle,
                    }}
                  >
                    <Text style={{ ...outfit('regular', 13), color: colors.textSecondary }}>VAT</Text>
                    <Text style={{ ...outfit('medium', 13), color: colors.textPrimary }}>
                      {formatQuotationMoney(purchaseOrderDetail.total_vat)}
                    </Text>
                  </View>
                  <View
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      paddingVertical: 12,
                      paddingHorizontal: 14,
                      borderTopWidth: 0.5,
                      borderTopColor: colors.borderSubtle,
                      backgroundColor: 'rgba(13, 27, 62, 0.06)',
                    }}
                  >
                    <Text style={{ ...outfit('medium', 14), color: colors.emphasis }}>Total</Text>
                    <Text style={{ ...outfit('medium', 14), color: colors.emphasis }}>
                      {formatQuotationMoney(
                        purchaseOrderDetail.total_incl_vat != null
                          ? purchaseOrderDetail.total_incl_vat
                          : purchaseOrderDetail.total_display
                      )}
                    </Text>
                  </View>
                </View>
              </>
            ) : null}
            {(!activeDetailTabs || detailTab === TAB_LINES) ? (
              <>
                <Text style={{ ...outfit('medium', 14), color: colors.textPrimary }}>Line items</Text>
                {purchaseOrderDetail.lines.length === 0 ? (
                  <Text style={[styles.emptyStateText, { marginTop: 8 }]}>No line items.</Text>
                ) : (
                  purchaseOrderDetail.lines.map((line) => (
                    <View
                      key={line.id}
                      style={[
                        styles.approvalLineRow,
                        { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
                      ]}
                    >
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.approvalType} numberOfLines={3}>
                          {line.item}
                        </Text>
                        <Text style={[styles.approvalOwner, { marginTop: 4 }]}>
                          {line.quantity} {line.unit || ''}
                          {line.category ? ` · ${line.category}` : ''}
                          {line.unit_price != null ? ` · @${formatQuotationMoney(line.unit_price)}` : ''}
                        </Text>
                      </View>
                      <Text style={{ ...outfit('medium', 13), color: colors.textPrimary, flexShrink: 0 }}>
                        {formatQuotationMoney(line.line_total)}
                      </Text>
                    </View>
                  ))
                )}
              </>
            ) : null}
          </View>
        ) : null}

        {detailKind === 'purchase_rfq' && purchaseRfqDetail ? (
          <View style={{ marginTop: 8 }}>
            {activeDetailTabs ? <DetailTabBar tabs={activeDetailTabs} active={detailTab} onChange={setDetailTab} /> : null}
            {(!activeDetailTabs || detailTab === TAB_OVERVIEW) ? (
              <>
                <Text style={{ ...outfit('medium', 14), color: colors.textPrimary }}>Request for quotation</Text>
                <Text style={[styles.meta, { marginTop: 8 }]}>Ref: {purchaseRfqDetail.ref}</Text>
                <Text style={styles.meta}>Status: {purchaseRfqDetail.status_label}</Text>
                <Text style={styles.meta}>Requisition: {purchaseRfqDetail.requisition_ref || '—'}</Text>
                <Text style={styles.meta}>Site: {purchaseRfqDetail.site || '—'}</Text>
                <Text style={styles.meta}>Store: {purchaseRfqDetail.store || '—'}</Text>
                {purchaseRfqDetail.sent_at ? <Text style={styles.meta}>Sent: {purchaseRfqDetail.sent_at}</Text> : null}
                {purchaseRfqDetail.awarded_supplier?.trim() ? (
                  <Text style={styles.meta}>Awarded supplier: {purchaseRfqDetail.awarded_supplier}</Text>
                ) : null}
                {purchaseRfqDetail.description?.trim() ? (
                  <Text style={[styles.moduleBody, { marginTop: 10 }]}>{purchaseRfqDetail.description.trim()}</Text>
                ) : null}
                {purchaseRfqDetail.requisition_description?.trim() ? (
                  <Text style={[styles.meta, { marginTop: 8 }]}>
                    Requisition note: {purchaseRfqDetail.requisition_description.trim()}
                  </Text>
                ) : null}
                {purchaseRfqDetail.invited_suppliers.length > 0 ? (
                  <>
                    <Text style={{ ...outfit('medium', 13), color: colors.textMuted, marginTop: 14, marginBottom: 6 }}>
                      Invited suppliers
                    </Text>
                    {purchaseRfqDetail.invited_suppliers.map((inv) => (
                      <View key={inv.id} style={styles.approvalLineRow}>
                        <Text style={styles.approvalType}>{inv.supplier || '—'}</Text>
                        <Text style={styles.approvalOwner}>
                          {inv.email || '—'} · {inv.status}
                        </Text>
                      </View>
                    ))}
                  </>
                ) : null}
                {purchaseRfqDetail.quotations.length > 0 ? (
                  <>
                    <Text style={{ ...outfit('medium', 13), color: colors.textMuted, marginTop: 14, marginBottom: 6 }}>
                      Supplier quotations
                    </Text>
                    {purchaseRfqDetail.quotations.map((q) => (
                      <Pressable
                        key={q.id}
                        style={styles.approvalLineRow}
                        onPress={() =>
                          openProcurementDetail({
                            moduleRoute: 'Supplier quotations',
                            detailKind: 'supplier_quotation',
                            recordId: q.id,
                            titleHint: q.quotation_ref || q.supplier,
                          })
                        }
                      >
                        <Text style={styles.approvalType}>{q.supplier || '—'}</Text>
                        <Text style={styles.approvalOwner}>
                          {q.quotation_ref || '—'} · {q.status_label} · {fmtMoney(q.total)}
                          {' · View'}
                        </Text>
                      </Pressable>
                    ))}
                  </>
                ) : null}
                {purchaseRfqDetail.awarded_quotation ? (
                  <Text style={[styles.meta, { marginTop: 12 }]}>
                    Awarded: {purchaseRfqDetail.awarded_quotation.supplier || '—'}
                    {purchaseRfqDetail.awarded_quotation.quotation_ref
                      ? ` · ${purchaseRfqDetail.awarded_quotation.quotation_ref}`
                      : ''}
                    {' · '}
                    {fmtMoney(purchaseRfqDetail.awarded_quotation.total)}
                  </Text>
                ) : null}
              </>
            ) : null}
            {(!activeDetailTabs || detailTab === TAB_LINES) ? (
              <>
                <Text style={{ ...outfit('medium', 14), color: colors.textPrimary }}>RFQ line items</Text>
                {purchaseRfqDetail.lines.length === 0 ? (
                  <Text style={[styles.emptyStateText, { marginTop: 8 }]}>No line items.</Text>
                ) : (
                  purchaseRfqDetail.lines.map((line) => (
                    <View key={line.id} style={styles.approvalLineRow}>
                      <Text style={styles.approvalType}>{line.item}</Text>
                      <Text style={styles.approvalOwner}>
                        {line.quantity} {line.unit || ''}
                        {line.note?.trim() ? ` · ${line.note.trim()}` : ''}
                      </Text>
                    </View>
                  ))
                )}
              </>
            ) : null}
          </View>
        ) : null}

        {detailKind === 'supplier_quotation' && supplierQuotationDetail ? (
          <View style={{ marginTop: 8 }}>
            {activeDetailTabs ? <DetailTabBar tabs={activeDetailTabs} active={detailTab} onChange={setDetailTab} /> : null}
            {(!activeDetailTabs || detailTab === TAB_OVERVIEW) ? (
              <>
                <Text style={{ ...outfit('medium', 14), color: colors.textPrimary }}>Supplier quotation</Text>
                <Text style={[styles.meta, { marginTop: 8 }]}>Ref: {supplierQuotationDetail.ref}</Text>
                <Text style={styles.meta}>Supplier: {supplierQuotationDetail.supplier_name || '—'}</Text>
                <Text style={styles.meta}>Status: {supplierQuotationDetail.status_label}</Text>
                <Text style={styles.meta}>RFQ: {supplierQuotationDetail.rfq_no || '—'}</Text>
                <Text style={styles.meta}>Requisition: {supplierQuotationDetail.requisition_ref || '—'}</Text>
                {supplierQuotationDetail.quotation_date ? (
                  <Text style={styles.meta}>Quotation date: {supplierQuotationDetail.quotation_date}</Text>
                ) : null}
                {supplierQuotationDetail.valid_until ? (
                  <Text style={styles.meta}>Valid until: {supplierQuotationDetail.valid_until}</Text>
                ) : null}
                <Text style={[styles.meta, { marginTop: 8 }]}>
                  Subtotal: {fmtMoney(supplierQuotationDetail.subtotal)} · Total: {fmtMoney(supplierQuotationDetail.total)}
                </Text>
                {supplierQuotationDetail.rfq_id?.trim() ? (
                  <Pressable
                    style={{ marginTop: 12 }}
                    onPress={() =>
                      openProcurementDetail({
                        moduleRoute: 'Purchase RFQs',
                        detailKind: 'purchase_rfq',
                        recordId: supplierQuotationDetail.rfq_id,
                        titleHint: supplierQuotationDetail.rfq_no,
                      })
                    }
                  >
                    <Text style={{ ...outfit('medium', 13), color: colors.accentTeal }}>View linked RFQ</Text>
                  </Pressable>
                ) : null}
              </>
            ) : null}
            {(!activeDetailTabs || detailTab === TAB_LINES) ? (
              <>
                <Text style={{ ...outfit('medium', 14), color: colors.textPrimary }}>Quotation lines</Text>
                {supplierQuotationDetail.lines.length === 0 ? (
                  <Text style={[styles.emptyStateText, { marginTop: 8 }]}>No line items.</Text>
                ) : (
                  supplierQuotationDetail.lines.map((line) => (
                    <View
                      key={line.id}
                      style={[
                        styles.approvalLineRow,
                        { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
                      ]}
                    >
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.approvalType} numberOfLines={3}>
                          {line.item}
                        </Text>
                        <Text style={[styles.approvalOwner, { marginTop: 4 }]}>
                          {line.quantity} {line.unit || ''}
                          {line.unit_price != null ? ` · @${fmtMoney(line.unit_price)}` : ''}
                          {line.note?.trim() ? ` · ${line.note.trim()}` : ''}
                        </Text>
                      </View>
                      <Text style={{ ...outfit('medium', 13), color: colors.textPrimary, flexShrink: 0 }}>
                        {fmtMoney(line.line_total)}
                      </Text>
                    </View>
                  ))
                )}
              </>
            ) : null}
          </View>
        ) : null}

        {detailKind === 'approval' && approvalDetailEffective ? (
          <View style={{ marginTop: 8 }}>
            {activeDetailTabs ? <DetailTabBar tabs={activeDetailTabs} active={detailTab} onChange={setDetailTab} /> : null}
            {approvalDetailEffective.kind === 'delivery_note' ||
            parseApprovalCompositeId(approvalDetailEffective.id)?.kind === 'delivery_note' ? (
              <Pressable
                style={[styles.detailsButton, { marginBottom: 12 }]}
                onPress={() => {
                  const numericId = parseApprovalCompositeId(approvalDetailEffective.id)?.numericId ?? recordId;
                  navigation.navigate('DeliveryNoteLines', { deliveryNoteId: numericId });
                }}
              >
                <Text style={styles.detailsButtonText}>Open delivery note workspace</Text>
              </Pressable>
            ) : null}
            {(!activeDetailTabs || detailTab === TAB_OVERVIEW) ? (
              <>
                <Text style={{ ...outfit('medium', 16), color: colors.textPrimary }}>{approvalDetailEffective.type}</Text>
                {approvalDetailEffective.subject?.trim() ? (
                  <Text style={{ ...outfit('regular', 15), color: colors.textSecondary, marginTop: 8, lineHeight: 22 }}>
                    {approvalDetailEffective.subject.trim()}
                  </Text>
                ) : null}
                <Text style={[styles.meta, { marginTop: 10 }]}>Ref: {approvalDetailEffective.ref}</Text>
                <Text style={styles.meta}>Status: {formatWorkflowStatus(approvalDetailEffective.status)}</Text>
                {approvalDetailEffective.kind === 'delivery_note' ||
                parseApprovalCompositeId(approvalDetailEffective.id)?.kind === 'delivery_note' ? (
                  <>
                    <Text style={styles.meta}>
                      Customer: {approvalDetailEffective.customer_name?.trim() || approvalDetailEffective.owner || '—'}
                    </Text>
                    <Text style={styles.meta}>
                      Prepared: {approvalDetailEffective.prepared_date ?? approvalDetailEffective.requested_date ?? '—'}
                    </Text>
                    <Text style={styles.meta}>Despatch: {approvalDetailEffective.despatch_date ?? '—'}</Text>
                    {approvalDetailEffective.order_no?.trim() ? (
                      <Text style={styles.meta}>Order no.: {approvalDetailEffective.order_no.trim()}</Text>
                    ) : null}
                  </>
                ) : (
                  <>
                    <Text style={styles.meta}>Requested: {approvalDetailEffective.requested_date ?? '—'}</Text>
                    <Text style={styles.meta}>Requested by: {approvalDetailEffective.owner}</Text>
                  </>
                )}
                <Text style={styles.meta}>Comment: {approvalDetailEffective.approval_comment ?? '—'}</Text>
                {approvalDetailEffective.priority ? (
                  <Text style={styles.meta}>Priority: {approvalDetailEffective.priority}</Text>
                ) : null}
              </>
            ) : null}
            {(!activeDetailTabs || detailTab === TAB_LINES) ? (
              <>
                <Text style={{ ...outfit('medium', 14), color: colors.textPrimary, marginTop: 4 }}>Product lines</Text>
                {approvalDetailEffective.lines.length === 0 ? (
                  <Text style={[styles.emptyStateText, { marginTop: 8 }]}>No line items on this delivery note.</Text>
                ) : (
                  approvalDetailEffective.lines.map((line) => (
                    <View
                      key={line.id}
                      style={{
                        marginTop: 10,
                        padding: 12,
                        borderRadius: 12,
                        backgroundColor: colors.surface,
                        borderWidth: 0.5,
                        borderColor: colors.borderSubtle,
                      }}
                    >
                      {line.product_code ? (
                        <Text style={{ ...outfit('medium', 12), color: colors.accentTeal }}>{line.product_code}</Text>
                      ) : null}
                      <Text style={{ ...outfit('medium', 15), color: colors.textPrimary, marginTop: line.product_code ? 4 : 0 }}>
                        {line.item}
                      </Text>
                      <Text style={{ ...outfit('regular', 13), color: colors.textSecondary, marginTop: 6 }}>
                        Qty {line.quantity}
                        {line.unit ? ` ${line.unit}` : ''}
                        {line.category ? ` · ${line.category}` : ''}
                      </Text>
                    </View>
                  ))
                )}
              </>
            ) : null}
          </View>
        ) : null}

        {detailKind === 'leave' && leaveDetail ? (
          <View style={{ marginTop: 20 }}>
            {activeDetailTabs ? <DetailTabBar tabs={activeDetailTabs} active={detailTab} onChange={setDetailTab} /> : null}
            {(!activeDetailTabs || detailTab === TAB_OVERVIEW) ? (
              <>
                <Text style={{ ...outfit('medium', 14), color: colors.textPrimary }}>Leave request</Text>
                <Text style={[styles.meta, { marginTop: 8 }]}>Ref: {leaveDetail.id}</Text>
                <Text style={styles.meta}>Type: {leaveDetail.leave_type}</Text>
                <Text style={styles.meta}>Status: {leaveDetail.status}</Text>
                <Text style={styles.meta}>
                  Dates: {leaveDetail.date_start ?? '—'} → {leaveDetail.date_end ?? '—'}
                </Text>
                {leaveDetail.days_requested != null ? <Text style={styles.meta}>Days: {leaveDetail.days_requested}</Text> : null}
              </>
            ) : null}
            {(!activeDetailTabs || detailTab === TAB_LINES) ? (
              <>
                <Text style={{ ...outfit('medium', 14), color: colors.textPrimary }}>Notes</Text>
                {leaveDetail.reason ? <Text style={[styles.moduleBody, { marginTop: 10 }]}>Reason: {leaveDetail.reason}</Text> : null}
                {leaveDetail.notes ? <Text style={[styles.moduleBody, { marginTop: 8 }]}>Notes: {leaveDetail.notes}</Text> : null}
                {leaveDetail.manager_approved_at ? (
                  <Text style={[styles.meta, { marginTop: 8 }]}>Manager approved: {leaveDetail.manager_approved_at}</Text>
                ) : null}
                {leaveDetail.approved_at ? <Text style={[styles.meta, { marginTop: 4 }]}>Approved: {leaveDetail.approved_at}</Text> : null}
                {leaveDetail.created_at ? <Text style={[styles.meta, { marginTop: 4 }]}>Created: {leaveDetail.created_at}</Text> : null}
              </>
            ) : null}
          </View>
        ) : null}

        {detailKind === 'product' && productDetail ? (
          <MasterDataDetailPresentation
            sections={[
              {
                title: 'Product',
                fields: [
                  { label: 'Code', value: productDetail.code },
                  { label: 'Name', value: productDetail.name },
                  { label: 'Status', value: productDetail.status },
                  { label: 'Type', value: productDetail.product_type },
                  { label: 'Category', value: productDetail.category || productDetail.category_id },
                  { label: 'Unit', value: productDetail.unit || productDetail.unit_id },
                  { label: 'Linked part', value: productDetail.part_code },
                  { label: 'Part description', value: productDetail.part_description },
                ],
              },
            ]}
          />
        ) : null}

        {detailKind === 'part' && partDetail ? (
          <View style={{ marginTop: 20 }}>
            {activeDetailTabs ? <DetailTabBar tabs={activeDetailTabs} active={detailTab} onChange={setDetailTab} /> : null}
            {(!activeDetailTabs || detailTab === TAB_OVERVIEW) ? (
              <>
                <Text style={{ ...outfit('medium', 14), color: colors.textPrimary }}>Part</Text>
                <Text style={[styles.meta, { marginTop: 8 }]}>Code: {partDetail.code}</Text>
                <Text style={styles.meta}>{partDetail.description}</Text>
                <Text style={styles.meta}>Status: {partDetail.status}</Text>
                <Text style={styles.meta}>Category: {partDetail.category}</Text>
                <Text style={styles.meta}>Supplier: {partDetail.supplier}</Text>
                <Text style={styles.meta}>Unit: {partDetail.unit}</Text>
                <Text style={styles.meta}>Stock on hand: {partDetail.stock_on_hand}</Text>
              </>
            ) : null}
            {(!activeDetailTabs || detailTab === TAB_LINES) ? (
              <>
                <Text style={{ ...outfit('medium', 14), color: colors.textPrimary }}>By store</Text>
                {partDetail.stock_by_store.length === 0 ? (
                  <Text style={[styles.emptyStateText, { marginTop: 8 }]}>No store breakdown.</Text>
                ) : (
                  partDetail.stock_by_store.map((row, idx) => (
                    <View key={`${row.store_name}-${idx}`} style={styles.approvalLineRow}>
                      <Text style={styles.approvalType}>{row.store_name}</Text>
                      <Text style={styles.approvalOwner}>
                        {row.quantity} · {row.status}
                      </Text>
                    </View>
                  ))
                )}
              </>
            ) : null}
            {canCrud(portal, 'parts', 'update') ? (
              <Pressable
                style={[styles.detailsButton, { marginTop: 14 }]}
                onPress={() => navigation.navigate('PartCatalogEdit', { moduleRoute: 'Part catalog', recordId })}
              >
                <Text style={styles.detailsButtonText}>Edit catalog part</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {detailKind === 'part_in_store' && partInStoreDetail ? (
          <View style={{ marginTop: 8 }}>
            <MasterDataDetailPresentation
              sections={[
                {
                  title: 'Part in store',
                  fields: [
                    { label: 'Code', value: partInStoreDetail.code },
                    { label: 'Description', value: partInStoreDetail.description },
                    { label: 'Store', value: partInStoreDetail.store_name },
                    { label: 'Quantity', value: `${partInStoreDetail.quantity} ${partInStoreDetail.unit || ''}`.trim() },
                    { label: 'Min / max', value: `${partInStoreDetail.min_qty} / ${partInStoreDetail.max_qty}` },
                    { label: 'Status', value: partInStoreDetail.status },
                    { label: 'Tracking', value: partInStoreDetail.tracking_method },
                  ],
                },
              ]}
            />
            {partInStoreDetail.catalog_part_id ? (
              <Pressable
                style={[styles.detailsButton, { marginTop: 12 }]}
                onPress={() =>
                  navigation.navigate('RecordDetail', {
                    moduleRoute: 'Part catalog',
                    detailKind: 'part',
                    recordId: partInStoreDetail.catalog_part_id!,
                    titleHint: partInStoreDetail.catalog_part_code,
                  })
                }
              >
                <Text style={styles.detailsButtonText}>Open catalog part {partInStoreDetail.catalog_part_code}</Text>
              </Pressable>
            ) : null}
            {canCrudOrLegacy(portal, 'parts_in_store', 'update', PARTS_MGMT_LEGACY.parts_in_store) ? (
              <Pressable
                style={[styles.detailsButton, { marginTop: 14 }]}
                onPress={() =>
                  navigation.navigate('PartsMgmtEdit', {
                    kind: 'in_store',
                    moduleRoute: PARTS_IN_STORE_ROUTE,
                    recordId,
                  })
                }
              >
                <Text style={styles.detailsButtonText}>Edit part in store</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {detailKind === 'part_expiration' && partExpirationDetail ? (
          <View style={{ marginTop: 20 }}>
            <Text style={{ ...outfit('medium', 14), color: colors.textPrimary }}>Expiration lot</Text>
            <Text style={[styles.meta, { marginTop: 8 }]}>GRN: {partExpirationDetail.receipt_no}</Text>
            <Text style={styles.meta}>Part: {partExpirationDetail.part_code} — {partExpirationDetail.part_description}</Text>
            <Text style={styles.meta}>Batch: {partExpirationDetail.batch_number ?? '—'}</Text>
            <Text style={styles.meta}>Manufacture: {partExpirationDetail.manufacture_date ?? '—'}</Text>
            <Text style={styles.meta}>Expires: {partExpirationDetail.expired_date ?? '—'}</Text>
            <Text style={styles.meta}>Quantity: {partExpirationDetail.quantity}</Text>
            <Text style={styles.meta}>Status: {partExpirationDetail.status}</Text>
            {canCrudOrLegacy(portal, 'part_expiration', 'update', PARTS_MGMT_LEGACY.part_expiration) ? (
              <Pressable
                style={[styles.detailsButton, { marginTop: 14 }]}
                onPress={() =>
                  navigation.navigate('PartExpirationForm', {
                    moduleRoute: PART_EXPIRATION_ROUTE,
                    recordId,
                  })
                }
              >
                <Text style={styles.detailsButtonText}>Edit expiration lot</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {detailKind === 'part_conversion' && partConversionDetail ? (
          <View style={{ marginTop: 20 }}>
            <Text style={{ ...outfit('medium', 14), color: colors.textPrimary }}>Part conversion</Text>
            <Text style={[styles.meta, { marginTop: 8 }]}>
              {partConversionDetail.part_code} — {partConversionDetail.part_description}
            </Text>
            <Text style={styles.meta}>
              1 {partConversionDetail.order_unit} = {partConversionDetail.exchange_rate} (catalog unit)
            </Text>
            {partConversionDetail.part_status ? (
              <Text style={styles.meta}>Part status: {partConversionDetail.part_status}</Text>
            ) : null}
            {canCrudOrLegacy(portal, 'part_conversions', 'update', PARTS_MGMT_LEGACY.part_conversions) ? (
              <Pressable
                style={[styles.detailsButton, { marginTop: 14 }]}
                onPress={() =>
                  navigation.navigate('PartsMgmtEdit', {
                    kind: 'conversion',
                    moduleRoute: PART_CONVERSIONS_ROUTE,
                    recordId,
                  })
                }
              >
                <Text style={styles.detailsButtonText}>Edit conversion</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {detailKind === 'price_catalog' && priceCatalogDetail ? (
          <View style={{ marginTop: 20 }}>
            <Text style={{ ...outfit('medium', 14), color: colors.textPrimary }}>Price catalog</Text>
            <Text style={[styles.meta, { marginTop: 8 }]}>
              {priceCatalogDetail.part_code} — {priceCatalogDetail.part_description}
            </Text>
            <Text style={styles.meta}>
              {priceCatalogDetail.currency} {priceCatalogDetail.price} · {priceCatalogDetail.status}
            </Text>
            <Text style={styles.meta}>
              Valid {priceCatalogDetail.start_date ?? '—'} → {priceCatalogDetail.end_date ?? '—'}
            </Text>
            {priceCatalogDetail.is_consumption_active ? (
              <Text style={[styles.meta, { color: colors.statusApprovedText }]}>Used for consumption today</Text>
            ) : null}
            {priceCatalogDetail.source ? <Text style={styles.meta}>Source: {priceCatalogDetail.source}</Text> : null}
            {priceCatalogDetail.notes ? <Text style={styles.meta}>Notes: {priceCatalogDetail.notes}</Text> : null}
            {priceCatalogDetail.sibling_rows?.length ? (
              <>
                <Text style={{ ...outfit('medium', 14), color: colors.textPrimary, marginTop: 16 }}>Other rows for this part</Text>
                {priceCatalogDetail.sibling_rows.map((row) => (
                  <View key={row.id} style={styles.approvalLineRow}>
                    <Text style={styles.approvalType}>
                      {row.currency} {row.price} · {row.status}
                    </Text>
                    <Text style={styles.approvalOwner}>
                      {row.start_date ?? '—'} → {row.end_date ?? '—'}
                      {row.is_consumption_active ? ' · active today' : ''}
                    </Text>
                  </View>
                ))}
              </>
            ) : null}
            {canCrudOrLegacy(portal, 'price_catalog', 'update', PARTS_MGMT_LEGACY.price_catalog) ? (
              <Pressable
                style={[styles.detailsButton, { marginTop: 14 }]}
                onPress={() =>
                  navigation.navigate('PartsMgmtEdit', {
                    kind: 'price_catalog',
                    moduleRoute: PRICE_CATALOG_ROUTE,
                    recordId,
                  })
                }
              >
                <Text style={styles.detailsButtonText}>Edit price row</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {detailKind === 'support' && supportDetail ? (
          <View style={{ marginTop: 20 }}>
            {activeDetailTabs ? <DetailTabBar tabs={activeDetailTabs} active={detailTab} onChange={setDetailTab} /> : null}
            {(!activeDetailTabs || detailTab === TAB_OVERVIEW) ? (
              <>
                <Text style={{ ...outfit('medium', 14), color: colors.textPrimary }}>Support ticket</Text>
                <Text style={[styles.meta, { marginTop: 8 }]}>No.: {supportDetail.ticket_number}</Text>
                <Text style={styles.meta}>Status: {supportDetail.status_label}</Text>
                <Text style={styles.meta}>Category: {supportDetail.category}</Text>
                <Text style={styles.meta}>Created: {supportDetail.created_at ?? '—'}</Text>
                <Text style={{ ...outfit('medium', 13), color: colors.textPrimary, marginTop: 14 }}>{supportDetail.subject}</Text>
                <Text style={[styles.moduleBody, { marginTop: 8 }]}>{supportDetail.description}</Text>
              </>
            ) : null}
            {(!activeDetailTabs || detailTab === TAB_LINES) ? (
              <>
                <Text style={{ ...outfit('medium', 14), color: colors.textPrimary }}>Messages</Text>
                {supportDetail.messages.length === 0 ? (
                  <Text style={[styles.emptyStateText, { marginTop: 8 }]}>No messages yet.</Text>
                ) : (
                  supportDetail.messages.map((m) => (
                    <View key={m.id} style={[styles.approvalLineRow, { borderBottomWidth: 0.5, borderBottomColor: colors.borderSubtle }]}>
                      <Text style={styles.approvalType}>{m.author}</Text>
                      <Text style={styles.meta}>{m.created_at ?? '—'}</Text>
                      <Text style={[styles.moduleBody, { marginTop: 6 }]}>{m.body}</Text>
                    </View>
                  ))
                )}
              </>
            ) : null}
          </View>
        ) : null}

        {detailKind === 'notification' && notificationPreview ? (
          <View style={{ marginTop: 20 }}>
            <Text style={{ ...outfit('medium', 14), color: colors.textPrimary }}>Notification</Text>
            <Text style={[styles.meta, { marginTop: 8 }]}>{notificationPreview.created_at ?? '—'}</Text>
            {notificationPreview.module ? <Text style={styles.meta}>Module: {notificationPreview.module}</Text> : null}
            <Text style={[styles.meta, { marginTop: 8 }]}>{notificationPreview.read || notificationMarkedRead ? 'Read' : 'Unread'}</Text>
            <Text style={{ ...outfit('medium', 14), color: colors.textPrimary, marginTop: 14 }}>{notificationPreview.title}</Text>
            <Text style={[styles.moduleBody, { marginTop: 10 }]}>{notificationPreview.body}</Text>
            {(notificationPreview.module ?? '').trim() === 'Emails' ? (
              <Pressable
                onPress={() => {
                  void markRead();
                  navigateToEmailsTab(navigation, notificationPreview.target_id);
                }}
                style={{ marginTop: 16, paddingVertical: 12, borderRadius: 12, backgroundColor: colors.brand, alignItems: 'center' }}
              >
                <Text style={{ ...outfit('medium', 14), color: '#fff' }}>Open email</Text>
              </Pressable>
            ) : null}
            {!(notificationPreview.read || notificationMarkedRead) ? (
              <Pressable
                onPress={() => void markRead()}
                style={{ marginTop: 16, paddingVertical: 12, borderRadius: 12, backgroundColor: colors.primaryNavy, alignItems: 'center' }}
              >
                <Text style={{ ...outfit('medium', 14), color: '#fff' }}>Mark as read</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {detailKind === 'stock_line' && stockLine ? (
          <View style={{ marginTop: 20 }}>
            <Text style={{ ...outfit('medium', 14), color: colors.textPrimary }}>Stock line</Text>
            {stockStoreName ? <Text style={[styles.meta, { marginTop: 8 }]}>Store: {stockStoreName}</Text> : null}
            <Text style={styles.meta}>Code: {stockLine.code}</Text>
            <Text style={styles.meta}>{stockLine.description}</Text>
            <Text style={styles.meta}>Qty: {stockLine.quantity}</Text>
            <Text style={styles.meta}>
              Min / max: {stockLine.min_qty ?? '—'} / {stockLine.max_qty ?? '—'}
            </Text>
            <Text style={styles.meta}>Status: {stockLine.status}</Text>
            <Text style={styles.meta}>Category: {stockLine.category}</Text>
            <Text style={styles.meta}>Supplier: {stockLine.supplier}</Text>
            <Text style={styles.meta}>Unit: {stockLine.unit}</Text>
          </View>
        ) : null}

        {detailKind === 'attendance' && attendancePreview ? (
          <View style={{ marginTop: 20 }}>
            <Text style={{ ...outfit('medium', 14), color: colors.textPrimary }}>Attendance</Text>
            <Text style={[styles.meta, { marginTop: 8 }]}>Date: {attendancePreview.date ?? '—'}</Text>
            <Text style={styles.meta}>Status: {attendancePreview.status}</Text>
            <Text style={styles.meta}>In: {attendancePreview.check_in ?? '—'}</Text>
            <Text style={styles.meta}>Out: {attendancePreview.check_out ?? '—'}</Text>
            <Text style={styles.meta}>Hours: {attendancePreview.hours_worked ?? '—'}</Text>
            <Text style={styles.meta}>Overtime: {attendancePreview.overtime_hours.toFixed(2)}</Text>
            <Text style={styles.meta}>Source: {attendancePreview.source}</Text>
          </View>
        ) : null}

        {detailKind === 'crm_customer' && crmCustomerDetail ? (
          <MasterDataDetailPresentation
            sections={[
              {
                title: 'Identity',
                fields: [
                  { label: 'Code', value: crmCustomerDetail.code },
                  { label: 'Name', value: crmCustomerDetail.name },
                  { label: 'Status', value: crmCustomerDetail.status },
                ],
              },
              {
                title: 'Contact',
                fields: [
                  { label: 'Contact person', value: crmCustomerDetail.contact_person_name },
                  { label: 'Mobile', value: crmCustomerDetail.contact_person_mobile },
                  { label: 'Email', value: crmCustomerDetail.contact_person_email },
                  { label: 'Designation', value: crmCustomerDetail.contact_person_designation },
                  { label: 'Address', value: crmCustomerDetail.address },
                ],
              },
              {
                title: 'Tax',
                fields: [
                  { label: 'TIN', value: crmCustomerDetail.tin },
                  { label: 'VRN', value: crmCustomerDetail.vrn },
                ],
              },
            ]}
          />
        ) : null}

        {detailKind === 'trading_client' && tradingClientDetail ? (
          <View style={{ marginTop: 8 }}>
            <Text style={{ ...outfit('medium', 14), color: colors.textPrimary }}>Client</Text>
            <Text style={[styles.meta, { marginTop: 8 }]}>Code: {tradingClientDetail.code}</Text>
            <Text style={styles.meta}>Status: {tradingClientDetail.status}</Text>
            <Text style={styles.meta}>Contact: {tradingClientDetail.contact_person_name || '—'}</Text>
            <Text style={styles.meta}>Mobile: {tradingClientDetail.contact_person_mobile || '—'}</Text>
            <Text style={styles.meta}>Email: {tradingClientDetail.contact_person_email || '—'}</Text>
            <Text style={styles.meta}>Designation: {tradingClientDetail.contact_person_designation || '—'}</Text>
            <Text style={[styles.moduleBody, { marginTop: 10 }]}>{tradingClientDetail.address || '—'}</Text>
            <Text style={styles.meta}>TIN: {tradingClientDetail.tin || '—'}</Text>
            <Text style={styles.meta}>VRN: {tradingClientDetail.vrn || '—'}</Text>
            {tradingClientDetail.tax_liability_category ? (
              <Text style={styles.meta}>Tax liability: {tradingClientDetail.tax_liability_category}</Text>
            ) : null}
          </View>
        ) : null}

        {detailKind === 'trading_client_request' && tradingClientRequestDetail ? (
          <View style={{ marginTop: 8 }}>
            {activeDetailTabs ? <DetailTabBar tabs={activeDetailTabs} active={detailTab} onChange={setDetailTab} /> : null}
            {(!activeDetailTabs || detailTab === TAB_OVERVIEW) ? (
              <>
                <Text style={{ ...outfit('medium', 14), color: colors.textPrimary }}>Client request</Text>
                <Text style={[styles.meta, { marginTop: 8 }]}>Ref: {tradingClientRequestDetail.ref}</Text>
                <Text style={styles.meta}>Client: {tradingClientRequestDetail.client_name}</Text>
                <Text style={styles.meta}>Status: {tradingClientRequestDetail.status_label}</Text>
                <Text style={styles.meta}>Date: {tradingClientRequestDetail.request_date ?? '—'}</Text>
                <Text style={styles.meta}>Needed by: {tradingClientRequestDetail.needed_by_date ?? '—'}</Text>
                {tradingClientRequestDetail.title?.trim() ? (
                  <Text style={[styles.moduleBody, { marginTop: 10 }]}>{tradingClientRequestDetail.title.trim()}</Text>
                ) : null}
                {tradingClientRequestDetail.notes?.trim() ? (
                  <Text style={[styles.moduleBody, { marginTop: 8 }]}>{tradingClientRequestDetail.notes.trim()}</Text>
                ) : null}
              </>
            ) : null}
            {(!activeDetailTabs || detailTab === TAB_LINES) ? (
              <>
                <Text style={{ ...outfit('medium', 14), color: colors.textPrimary, marginTop: activeDetailTabs ? 0 : 12 }}>
                  Line items
                </Text>
                {tradingClientRequestDetail.lines.length === 0 ? (
                  <Text style={[styles.emptyStateText, { marginTop: 8 }]}>No line items.</Text>
                ) : (
                  tradingClientRequestDetail.lines.map((line) => (
                    <View key={line.id} style={styles.approvalLineRow}>
                      <Text style={styles.approvalType} numberOfLines={3}>
                        {line.item}
                      </Text>
                      <Text style={[styles.approvalOwner, { marginTop: 4 }]}>
                        Qty {line.qty}
                        {line.unit ? ` ${line.unit}` : ''}
                      </Text>
                    </View>
                  ))
                )}
              </>
            ) : null}
          </View>
        ) : null}

        {detailKind === 'trading_client_quotation' && tradingClientQuotationDetail ? (
          <View style={{ marginTop: 8 }}>
            {activeDetailTabs ? <DetailTabBar tabs={activeDetailTabs} active={detailTab} onChange={setDetailTab} /> : null}
            {(!activeDetailTabs || detailTab === TAB_OVERVIEW) ? (
              <>
                <Text style={{ ...outfit('medium', 14), color: colors.textPrimary }}>Client quotation</Text>
                <Text style={[styles.meta, { marginTop: 8 }]}>Ref: {tradingClientQuotationDetail.ref}</Text>
                <Text style={styles.meta}>Client: {tradingClientQuotationDetail.client_name}</Text>
                <Text style={styles.meta}>Status: {tradingClientQuotationDetail.status_label}</Text>
                <Text style={styles.meta}>Date: {tradingClientQuotationDetail.quotation_date ?? '—'}</Text>
                <Text style={styles.meta}>Valid to: {tradingClientQuotationDetail.valid_date ?? '—'}</Text>
                {tradingClientQuotationDetail.source_request_ref ? (
                  <Text style={styles.meta}>Source request: {tradingClientQuotationDetail.source_request_ref}</Text>
                ) : null}
                <Text style={[styles.meta, { marginTop: 8 }]}>
                  Subtotal: {formatQuotationMoney(tradingClientQuotationDetail.total_selling_price)}
                </Text>
                <Text style={styles.meta}>VAT: {formatQuotationMoney(tradingClientQuotationDetail.total_vat)}</Text>
                <Text style={styles.meta}>Total: {formatQuotationMoney(tradingClientQuotationDetail.total_amount)}</Text>
              </>
            ) : null}
            {(!activeDetailTabs || detailTab === TAB_LINES) ? (
              <>
                <Text style={{ ...outfit('medium', 14), color: colors.textPrimary, marginTop: activeDetailTabs ? 0 : 12 }}>
                  Line items
                </Text>
                {tradingClientQuotationDetail.lines.length === 0 ? (
                  <Text style={[styles.emptyStateText, { marginTop: 8 }]}>No line items.</Text>
                ) : (
                  tradingClientQuotationDetail.lines.map((line) => (
                    <View
                      key={line.id}
                      style={[
                        styles.approvalLineRow,
                        { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
                      ]}
                    >
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.approvalType} numberOfLines={3}>
                          {line.item}
                        </Text>
                        <Text style={[styles.approvalOwner, { marginTop: 4 }]}>
                          {line.qty} {line.unit || ''}
                          {line.unit_price != null ? ` · @${formatQuotationMoney(line.unit_price)}` : ''}
                        </Text>
                      </View>
                      <Text style={{ ...outfit('medium', 13), color: colors.textPrimary, flexShrink: 0 }}>
                        {formatQuotationMoney(line.line_total)}
                      </Text>
                    </View>
                  ))
                )}
              </>
            ) : null}
          </View>
        ) : null}

        {detailKind === 'trading_sales_order' && tradingSalesOrderDetail ? (
          <View style={{ marginTop: 8 }}>
            {activeDetailTabs ? <DetailTabBar tabs={activeDetailTabs} active={detailTab} onChange={setDetailTab} /> : null}
            {(!activeDetailTabs || detailTab === TAB_OVERVIEW) ? (
              <>
                <Text style={{ ...outfit('medium', 14), color: colors.textPrimary }}>Sales order</Text>
                <Text style={[styles.meta, { marginTop: 8 }]}>Ref: {tradingSalesOrderDetail.ref}</Text>
                <Text style={styles.meta}>Client: {tradingSalesOrderDetail.client_name}</Text>
                <Text style={styles.meta}>Status: {tradingSalesOrderDetail.status_label}</Text>
                <Text style={styles.meta}>Order date: {tradingSalesOrderDetail.order_date ?? '—'}</Text>
                <Text style={styles.meta}>Delivery: {tradingSalesOrderDetail.delivery_date ?? '—'}</Text>
                {tradingSalesOrderDetail.quotation_ref ? (
                  <Text style={styles.meta}>Quotation: {tradingSalesOrderDetail.quotation_ref}</Text>
                ) : null}
                <Text style={[styles.meta, { marginTop: 8 }]}>
                  Subtotal: {formatQuotationMoney(tradingSalesOrderDetail.total_selling_price)}
                </Text>
                <Text style={styles.meta}>VAT: {formatQuotationMoney(tradingSalesOrderDetail.total_vat)}</Text>
                <Text style={styles.meta}>Total: {formatQuotationMoney(tradingSalesOrderDetail.total_amount)}</Text>
              </>
            ) : null}
            {(!activeDetailTabs || detailTab === TAB_LINES) ? (
              <>
                <Text style={{ ...outfit('medium', 14), color: colors.textPrimary, marginTop: activeDetailTabs ? 0 : 12 }}>
                  Line items
                </Text>
                {tradingSalesOrderDetail.lines.length === 0 ? (
                  <Text style={[styles.emptyStateText, { marginTop: 8 }]}>No line items.</Text>
                ) : (
                  tradingSalesOrderDetail.lines.map((line) => (
                    <View
                      key={line.id}
                      style={[
                        styles.approvalLineRow,
                        { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
                      ]}
                    >
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.approvalType} numberOfLines={3}>
                          {line.item}
                        </Text>
                        <Text style={[styles.approvalOwner, { marginTop: 4 }]}>
                          {line.qty} {line.unit || ''}
                          {line.qty_fulfilled > 0 ? ` · fulfilled ${line.qty_fulfilled}` : ''}
                          {line.unit_price != null ? ` · @${formatQuotationMoney(line.unit_price)}` : ''}
                        </Text>
                      </View>
                      <Text style={{ ...outfit('medium', 13), color: colors.textPrimary, flexShrink: 0 }}>
                        {formatQuotationMoney(line.line_total)}
                      </Text>
                    </View>
                  ))
                )}
              </>
            ) : null}
          </View>
        ) : null}

        {detailKind === 'supplier' && supplierDetail ? (
          <View style={{ marginTop: 8 }}>
            <MasterDataDetailPresentation
              sections={[
                {
                  title: 'Identity',
                  fields: [
                    { label: 'Code', value: supplierDetail.code },
                    { label: 'Name', value: supplierDetail.name },
                    { label: 'Status', value: supplierDetail.status },
                  ],
                },
                {
                  title: 'Contact',
                  fields: [
                    { label: 'Phone', value: supplierDetail.phone },
                    { label: 'Email', value: supplierDetail.email },
                    { label: 'Address', value: supplierDetail.address },
                  ],
                },
                {
                  title: 'Payment',
                  fields: [
                    { label: 'Payment type', value: supplierDetail.payment_type },
                    { label: 'Account', value: supplierDetail.account_no },
                    { label: 'Provider', value: supplierDetail.account_provider },
                    { label: 'Currency', value: supplierDetail.currency },
                  ],
                },
              ]}
            />
            {canCrud(portal, 'suppliers', 'update') ? (
              <Pressable
                style={[styles.detailsButton, { marginTop: 8 }]}
                onPress={() =>
                  navigation.navigate('MasterCatalogEdit', {
                    kind: 'supplier',
                    moduleRoute: 'Suppliers',
                    recordId,
                  })
                }
              >
                <Text style={styles.detailsButtonText}>Edit supplier</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {detailKind === 'finance_customer_invoice' && financeDetail.customerInvoice ? (
          <View style={{ marginTop: 8 }}>
            {activeDetailTabs ? <DetailTabBar tabs={activeDetailTabs} active={detailTab} onChange={setDetailTab} /> : null}
            {(!activeDetailTabs || detailTab === TAB_OVERVIEW) ? <CustomerInvoiceOverview d={financeDetail.customerInvoice} /> : null}
            {(!activeDetailTabs || detailTab === TAB_LINES) ? (
              <View style={{ marginTop: 8 }}>
                <Text style={{ ...outfit('medium', 14), color: colors.textPrimary }}>Line items</Text>
                <FinanceLinesSection lines={financeDetail.customerInvoice.lines} />
              </View>
            ) : null}
            {financeDetail.customerInvoice.can_record_payment &&
            (!activeDetailTabs || detailTab === TAB_OVERVIEW) ? (
              <Pressable
                style={[styles.primaryAction, { marginTop: 12 }]}
                onPress={() =>
                  navigation.navigate('CustomerPaymentRecord', {
                    invoiceId: recordId,
                    invoiceRef: financeDetail.customerInvoice!.ref,
                    dueAmount: financeDetail.customerInvoice!.payment?.due_amount ?? null,
                    currency: financeDetail.customerInvoice!.currency,
                  })
                }
              >
                <Text style={styles.primaryActionText}>Record customer receipt</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {detailKind === 'finance_proforma_invoice' && financeDetail.proformaInvoice ? (
          <View style={{ marginTop: 8 }}>
            {activeDetailTabs ? <DetailTabBar tabs={activeDetailTabs} active={detailTab} onChange={setDetailTab} /> : null}
            {(!activeDetailTabs || detailTab === TAB_OVERVIEW) ? <ProformaInvoiceOverview d={financeDetail.proformaInvoice} /> : null}
            {(!activeDetailTabs || detailTab === TAB_LINES) ? (
              <View style={{ marginTop: 8 }}>
                <Text style={{ ...outfit('medium', 14), color: colors.textPrimary }}>Line items</Text>
                <FinanceLinesSection lines={financeDetail.proformaInvoice.lines} />
              </View>
            ) : null}
          </View>
        ) : null}

        {detailKind === 'finance_payment' && financeDetail.payment ? (
          <View style={{ marginTop: 8 }}>
            {activeDetailTabs ? <DetailTabBar tabs={activeDetailTabs} active={detailTab} onChange={setDetailTab} /> : null}
            {(!activeDetailTabs || detailTab === TAB_OVERVIEW) ? <PaymentOverview d={financeDetail.payment} /> : null}
          </View>
        ) : null}

        {detailKind === 'finance_petty_cash_request' && financeDetail.pettyCash ? (
          <View style={{ marginTop: 8, paddingHorizontal: 4 }}>
            {financeDetail.pettyCash.request_type_label ? (
              <Text style={{ ...outfit('medium', 13), color: colors.textSecondary, marginBottom: 4 }}>
                {financeDetail.pettyCash.request_type_label}
                {financeDetail.pettyCash.request_category_label
                  ? ` · ${financeDetail.pettyCash.request_category_label}`
                  : ''}
                {financeDetail.pettyCash.currency ? ` · ${financeDetail.pettyCash.currency}` : ''}
              </Text>
            ) : null}
            <Text style={{ ...outfit('regular', 13), color: colors.textPrimary }}>{financeDetail.pettyCash.status_label}</Text>
            {financeDetail.pettyCash.requested_by_label ? (
              <StaffFinanceReadOnlyField label="Requested by" value={financeDetail.pettyCash.requested_by_label} />
            ) : null}
            {financeDetail.pettyCash.site_label ? (
              <StaffFinanceReadOnlyField label="Site" value={financeDetail.pettyCash.site_label} />
            ) : null}
            {financeDetail.pettyCash.store_label ? (
              <StaffFinanceReadOnlyField label="Store" value={financeDetail.pettyCash.store_label} />
            ) : null}
            {financeDetail.pettyCash.payment_method_label ? (
              <StaffFinanceReadOnlyField label="Payment method" value={financeDetail.pettyCash.payment_method_label} />
            ) : null}
            {financeDetail.pettyCash.requested_amount != null ? (
              <StaffFinanceReadOnlyField
                label="Requested amount"
                value={fmtMoney(financeDetail.pettyCash.requested_amount, financeDetail.pettyCash.currency)}
              />
            ) : null}
            {financeDetail.pettyCash.total_spent != null ? (
              <StaffFinanceReadOnlyField
                label="Total spent"
                value={fmtMoney(financeDetail.pettyCash.total_spent, financeDetail.pettyCash.currency)}
              />
            ) : null}
            {financeDetail.pettyCash.outstanding_amount != null ? (
              <StaffFinanceReadOnlyField
                label="Outstanding"
                value={fmtMoney(financeDetail.pettyCash.outstanding_amount, financeDetail.pettyCash.currency)}
              />
            ) : null}
            {financeDetail.pettyCash.refund_from_staff != null && financeDetail.pettyCash.refund_from_staff > 0 ? (
              <StaffFinanceReadOnlyField
                label="Refund from staff"
                value={fmtMoney(financeDetail.pettyCash.refund_from_staff, financeDetail.pettyCash.currency)}
              />
            ) : null}
            {financeDetail.pettyCash.refund_to_staff != null && financeDetail.pettyCash.refund_to_staff > 0 ? (
              <StaffFinanceReadOnlyField
                label="Refund to staff"
                value={fmtMoney(financeDetail.pettyCash.refund_to_staff, financeDetail.pettyCash.currency)}
              />
            ) : null}
            {financeDetail.pettyCash.retired_date ? (
              <StaffFinanceReadOnlyField label="Retired date" value={financeDetail.pettyCash.retired_date.slice(0, 10)} />
            ) : null}
            {financeDetail.pettyCash.debit_account ? (
              <StaffFinanceReadOnlyField
                label="Expense GL"
                value={`${financeDetail.pettyCash.debit_account.code} — ${financeDetail.pettyCash.debit_account.name}`}
              />
            ) : null}
            {financeDetail.pettyCash.retirement_notes ? (
              <StaffFinanceReadOnlyField label="Retirement notes" value={financeDetail.pettyCash.retirement_notes} />
            ) : null}
            {financeDetail.pettyCash.attachments && financeDetail.pettyCash.attachments.length > 0 ? (
              <View style={{ marginTop: 10 }}>
                <Text style={{ ...outfit('medium', 13), color: colors.textPrimary }}>Receipts</Text>
                {financeDetail.pettyCash.attachments.map((att) => (
                  <Pressable key={att.id} onPress={() => void safeOpenUrl(att.download_url)} style={{ marginTop: 6 }}>
                    <Text style={{ ...outfit('medium', 13), color: colors.accentTeal }}>{att.name}</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
            {financeDetail.pettyCash.lines && financeDetail.pettyCash.lines.length > 0 ? (
              <View style={{ marginTop: 10 }}>
                <Text style={{ ...outfit('medium', 13), color: colors.textPrimary }}>Lines</Text>
                {financeDetail.pettyCash.lines.map((line) => (
                  <Text key={line.id} style={{ ...outfit('regular', 13), color: colors.textSecondary, marginTop: 4 }}>
                    {line.line_description} — {line.amount.toLocaleString()} {line.currency}
                  </Text>
                ))}
              </View>
            ) : null}
            {financeDetail.pettyCash.can_edit &&
            financeDetail.pettyCash.request_type === 'imprest_retirement' ? (
              <Pressable
                style={[styles.detailsButton, { marginTop: 12 }]}
                onPress={() =>
                  navigation.navigate('StaffFinanceRetirementWorkspace', {
                    retirementId: recordId,
                    imprestId: financeDetail.pettyCash?.imprest_parent_id ?? undefined,
                  })
                }
              >
                <Text style={styles.detailsButtonText}>Continue editing</Text>
              </Pressable>
            ) : null}
            {financeDetail.pettyCash.can_edit &&
            (financeDetail.pettyCash.request_type === 'imprest' ||
              financeDetail.pettyCash.request_type === 'expense_claim') ? (
              <Pressable
                style={[styles.detailsButton, { marginTop: 12 }]}
                onPress={() =>
                  navigation.navigate('StaffFinanceRequestWorkspace', {
                    requestId: recordId,
                    requestType: financeDetail.pettyCash!.request_type as 'imprest' | 'expense_claim',
                    moduleRoute,
                  })
                }
              >
                <Text style={styles.detailsButtonText}>Continue editing</Text>
              </Pressable>
            ) : null}
            {financeDetail.pettyCash.can_submit_retirement ? (
              <Pressable
                style={[styles.primaryAction, { marginTop: 12 }]}
                onPress={() => navigation.navigate('PettyCashRetirement', { recordId })}
              >
                <Text style={styles.primaryActionText}>Start imprest retirement</Text>
              </Pressable>
            ) : null}
            {!financeDetail.pettyCash.viewer_is_requester && financeDetail.pettyCash.approval_ui ? (
              <StaffFinanceApprovalPanel
                token={token}
                recordId={recordId}
                detail={financeDetail.pettyCash}
                onUpdated={financeDetail.applyPettyCashDetail}
                onNotify={onPortalNotify}
              />
            ) : null}
          </View>
        ) : null}

        {(detailKind === 'finance_payment_voucher' || detailKind === 'finance_petty_cash_request') && financeDetail.paymentVoucher ? (
          <View style={{ marginTop: 8 }}>
            {activeDetailTabs ? <DetailTabBar tabs={activeDetailTabs} active={detailTab} onChange={setDetailTab} /> : null}
            {(!activeDetailTabs || detailTab === TAB_OVERVIEW) ? <PaymentVoucherOverview d={financeDetail.paymentVoucher} /> : null}
            {(!activeDetailTabs || detailTab === TAB_LINES) ? (
              <View style={{ marginTop: 8 }}>
                <Text style={{ ...outfit('medium', 14), color: colors.textPrimary }}>Line items</Text>
                <FinanceLinesSection
                  lines={financeDetail.paymentVoucher.lines.map((line) => ({
                    id: line.id,
                    description: line.description,
                    amount_excl_vat: line.amount,
                  }))}
                />
              </View>
            ) : null}
          </View>
        ) : null}

        {detailKind === 'finance_supplier_invoice' && financeDetail.supplierInvoice ? (
          <View style={{ marginTop: 8 }}>
            {activeDetailTabs ? <DetailTabBar tabs={activeDetailTabs} active={detailTab} onChange={setDetailTab} /> : null}
            {(!activeDetailTabs || detailTab === TAB_OVERVIEW) ? <SupplierInvoiceOverview d={financeDetail.supplierInvoice} /> : null}
            {(!activeDetailTabs || detailTab === TAB_LINES) ? (
              <View style={{ marginTop: 8 }}>
                <Text style={{ ...outfit('medium', 14), color: colors.textPrimary }}>Line items</Text>
                <FinanceLinesSection
                  lines={financeDetail.supplierInvoice.lines.map((line) => ({
                    id: line.id,
                    description: line.description,
                    quantity: line.quantity,
                    unit_price: line.unit_price,
                    line_total: line.line_total,
                  }))}
                />
              </View>
            ) : null}
          </View>
        ) : null}

        {detailKind === 'accounting_currency' && accountingDetail.currency ? (
          <View style={{ marginTop: 8 }}>
            {activeDetailTabs ? <DetailTabBar tabs={activeDetailTabs} active={detailTab} onChange={setDetailTab} /> : null}
            {(!activeDetailTabs || detailTab === TAB_OVERVIEW) ? <CurrencyOverview d={accountingDetail.currency} /> : null}
          </View>
        ) : null}

        {detailKind === 'accounting_exchange_rate_week' && accountingDetail.exchangeWeek ? (
          <View style={{ marginTop: 8 }}>
            {activeDetailTabs ? <DetailTabBar tabs={activeDetailTabs} active={detailTab} onChange={setDetailTab} /> : null}
            {(!activeDetailTabs || detailTab === TAB_OVERVIEW) ? <ExchangeRateWeekOverview d={accountingDetail.exchangeWeek} /> : null}
          </View>
        ) : null}

        {detailKind === 'accounting_supplier_wht_type' && accountingDetail.whtType ? (
          <View style={{ marginTop: 8 }}>
            {activeDetailTabs ? <DetailTabBar tabs={activeDetailTabs} active={detailTab} onChange={setDetailTab} /> : null}
            {(!activeDetailTabs || detailTab === TAB_OVERVIEW) ? <SupplierWhtTypeOverview d={accountingDetail.whtType} /> : null}
          </View>
        ) : null}

        {detailKind === 'accounting_period' && accountingDetail.period ? (
          <View style={{ marginTop: 8 }}>
            {activeDetailTabs ? <DetailTabBar tabs={activeDetailTabs} active={detailTab} onChange={setDetailTab} /> : null}
            {(!activeDetailTabs || detailTab === TAB_OVERVIEW) ? <AccountingPeriodOverview d={accountingDetail.period} /> : null}
          </View>
        ) : null}

        {detailKind === 'accounting_account' && accountingDetail.account ? (
          <View style={{ marginTop: 8 }}>
            {activeDetailTabs ? <DetailTabBar tabs={activeDetailTabs} active={detailTab} onChange={setDetailTab} /> : null}
            {(!activeDetailTabs || detailTab === TAB_OVERVIEW) ? <CoaAccountOverview d={accountingDetail.account} /> : null}
          </View>
        ) : null}

        {detailKind === 'accounting_journal_entry' && accountingDetail.journal ? (
          <View style={{ marginTop: 8 }}>
            {activeDetailTabs ? <DetailTabBar tabs={activeDetailTabs} active={detailTab} onChange={setDetailTab} /> : null}
            {(!activeDetailTabs || detailTab === TAB_OVERVIEW) ? <JournalEntryOverview d={accountingDetail.journal} /> : null}
            {(!activeDetailTabs || detailTab === TAB_LINES) ? (
              <View style={{ marginTop: 8 }}>
                <Text style={{ ...outfit('medium', 14), color: colors.textPrimary }}>Journal lines</Text>
                <JournalLinesList lines={accountingDetail.journal.lines} />
              </View>
            ) : null}
          </View>
        ) : null}

        {detailKind === 'accounting_fixed_asset' && accountingDetail.fixedAsset ? (
          <View style={{ marginTop: 8 }}>
            {activeDetailTabs ? <DetailTabBar tabs={activeDetailTabs} active={detailTab} onChange={setDetailTab} /> : null}
            {(!activeDetailTabs || detailTab === TAB_OVERVIEW) ? <FixedAssetOverview d={accountingDetail.fixedAsset} /> : null}
          </View>
        ) : null}

        {detailKind === 'accounting_depreciation_run' && accountingDetail.depreciationRun ? (
          <View style={{ marginTop: 8 }}>
            {activeDetailTabs ? <DetailTabBar tabs={activeDetailTabs} active={detailTab} onChange={setDetailTab} /> : null}
            {(!activeDetailTabs || detailTab === TAB_OVERVIEW) ? <DepreciationRunOverview d={accountingDetail.depreciationRun} /> : null}
            {(!activeDetailTabs || detailTab === TAB_LINES) ? (
              <View style={{ marginTop: 8 }}>
                <Text style={{ ...outfit('medium', 14), color: colors.textPrimary }}>Depreciation lines</Text>
                <DepreciationLinesList lines={accountingDetail.depreciationRun.lines} />
              </View>
            ) : null}
          </View>
        ) : null}

        {detailKind === 'accounting_bank_statement' && accountingDetail.bankStatement ? (
          <View style={{ marginTop: 8 }}>
            {activeDetailTabs ? <DetailTabBar tabs={activeDetailTabs} active={detailTab} onChange={setDetailTab} /> : null}
            {(!activeDetailTabs || detailTab === TAB_OVERVIEW) ? <BankStatementOverview d={accountingDetail.bankStatement} /> : null}
            {(!activeDetailTabs || detailTab === TAB_LINES) ? (
              <View style={{ marginTop: 8 }}>
                <Text style={{ ...outfit('medium', 14), color: colors.textPrimary }}>Statement lines</Text>
                <BankStatementLinesList lines={accountingDetail.bankStatement.lines} />
              </View>
            ) : null}
          </View>
        ) : null}

        {detailKind === 'accounting_cash_flow_map' && accountingDetail.cashFlowMap ? (
          <View style={{ marginTop: 8 }}>
            {activeDetailTabs ? <DetailTabBar tabs={activeDetailTabs} active={detailTab} onChange={setDetailTab} /> : null}
            {(!activeDetailTabs || detailTab === TAB_OVERVIEW) ? <CashFlowMapOverview d={accountingDetail.cashFlowMap} /> : null}
          </View>
        ) : null}

        {detailKind === 'hr_employee' && employeeDetail ? (
          <View style={{ marginTop: 8 }}>
            {activeDetailTabs ? <DetailTabBar tabs={activeDetailTabs} active={detailTab} onChange={setDetailTab} /> : null}
            {(!activeDetailTabs || detailTab === TAB_OVERVIEW) ? (
              <MasterDataDetailPresentation
                sections={[
                  {
                    title: 'Employee',
                    fields: [
                      { label: 'Code', value: employeeDetail.employee_code },
                      { label: 'Name', value: employeeDetail.name },
                      { label: 'Job title', value: employeeDetail.job_title },
                      { label: 'Status', value: employeeDetail.status },
                      { label: 'Hire date', value: employeeDetail.hire_date },
                    ],
                  },
                  {
                    title: 'Assignment',
                    fields: [
                      { label: 'Site', value: employeeDetail.site_name },
                      { label: 'Store', value: employeeDetail.store_name },
                      { label: 'Department', value: employeeDetail.department_name },
                      { label: 'Position', value: employeeDetail.position_name },
                      { label: 'Job grade', value: employeeDetail.job_grade_name },
                    ],
                  },
                ]}
              />
            ) : null}
          </View>
        ) : null}

        {detailKind === 'hr_leave_balance' && leaveBalanceDetail ? (
          <View style={{ marginTop: 8 }}>
            {activeDetailTabs ? <DetailTabBar tabs={activeDetailTabs} active={detailTab} onChange={setDetailTab} /> : null}
            {(!activeDetailTabs || detailTab === TAB_OVERVIEW) ? (
              <>
                <Text style={{ ...outfit('medium', 14), color: colors.textPrimary }}>Leave balance</Text>
                <Text style={[styles.meta, { marginTop: 8 }]}>Type: {leaveBalanceDetail.leave_type_name}</Text>
                <Text style={styles.meta}>Cycle: {leaveBalanceDetail.cycle_start ?? '—'} → {leaveBalanceDetail.cycle_end ?? '—'}</Text>
                <Text style={styles.meta}>Entitled: {leaveBalanceDetail.entitled_days != null ? `${Number(leaveBalanceDetail.entitled_days).toFixed(1)} days` : '—'}</Text>
                <Text style={styles.meta}>Taken: {leaveBalanceDetail.taken_days != null ? `${Number(leaveBalanceDetail.taken_days).toFixed(1)} days` : '—'}</Text>
                <Text style={styles.meta}>Pending: {leaveBalanceDetail.pending_days != null ? `${Number(leaveBalanceDetail.pending_days).toFixed(1)} days` : '—'}</Text>
                <Text style={styles.meta}>Carried: {leaveBalanceDetail.carried_forward != null ? `${Number(leaveBalanceDetail.carried_forward).toFixed(1)} days` : '—'}</Text>
                <Text style={styles.meta}>Balance: {leaveBalanceDetail.balance_days != null ? `${Number(leaveBalanceDetail.balance_days).toFixed(1)} days` : '—'}</Text>
              </>
            ) : null}
          </View>
        ) : null}

        {detailKind === 'hr_department' && hrCatalog.Departments.detail ? (
          <View style={{ marginTop: 8 }}>
            <Text style={{ ...outfit('medium', 14), color: colors.textPrimary }}>Department</Text>
            <Text style={[styles.meta, { marginTop: 8 }]}>Name: {hrCatalog.Departments.detail.name}</Text>
            <Text style={styles.meta}>Status: {hrCatalog.Departments.detail.status || '—'}</Text>
            {hrCatalog.Departments.detail.subtitle ? (
              <Text style={styles.meta}>Cost center: {hrCatalog.Departments.detail.subtitle}</Text>
            ) : null}
            {hrCatalog.Departments.detail.parent_name ? (
              <Text style={styles.meta}>Parent: {hrCatalog.Departments.detail.parent_name}</Text>
            ) : null}
            {hrCatalog.Departments.detail.manager_name ? (
              <Text style={styles.meta}>Manager: {hrCatalog.Departments.detail.manager_name}</Text>
            ) : null}
          </View>
        ) : null}

        {detailKind === 'hr_position' && hrCatalog.Positions.detail ? (
          <View style={{ marginTop: 8 }}>
            <Text style={{ ...outfit('medium', 14), color: colors.textPrimary }}>Position</Text>
            <Text style={[styles.meta, { marginTop: 8 }]}>Title: {hrCatalog.Positions.detail.title}</Text>
            <Text style={styles.meta}>Status: {hrCatalog.Positions.detail.status || '—'}</Text>
            {hrCatalog.Positions.detail.department_name ? (
              <Text style={styles.meta}>Department: {hrCatalog.Positions.detail.department_name}</Text>
            ) : null}
            {hrCatalog.Positions.detail.job_grade_name ? (
              <Text style={styles.meta}>Job grade: {hrCatalog.Positions.detail.job_grade_name}</Text>
            ) : null}
            {hrCatalog.Positions.detail.headcount != null ? (
              <Text style={styles.meta}>Headcount: {hrCatalog.Positions.detail.headcount}</Text>
            ) : null}
          </View>
        ) : null}

        {detailKind === 'hr_job_grade' && hrCatalog['Job grades'].detail ? (
          <View style={{ marginTop: 8 }}>
            <Text style={{ ...outfit('medium', 14), color: colors.textPrimary }}>Job grade</Text>
            <Text style={[styles.meta, { marginTop: 8 }]}>Name: {hrCatalog['Job grades'].detail.name}</Text>
            <Text style={styles.meta}>Status: {hrCatalog['Job grades'].detail.status || '—'}</Text>
            {hrCatalog['Job grades'].detail.subtitle ? (
              <Text style={styles.meta}>Code: {hrCatalog['Job grades'].detail.subtitle}</Text>
            ) : null}
          </View>
        ) : null}

        {detailKind === 'hr_leave_type' && hrCatalog['Leave types'].detail ? (
          <View style={{ marginTop: 8 }}>
            <Text style={{ ...outfit('medium', 14), color: colors.textPrimary }}>Leave type</Text>
            <Text style={[styles.meta, { marginTop: 8 }]}>Name: {hrCatalog['Leave types'].detail.name}</Text>
            {hrCatalog['Leave types'].detail.code ? (
              <Text style={styles.meta}>Code: {hrCatalog['Leave types'].detail.code}</Text>
            ) : null}
            <Text style={styles.meta}>
              Entitled:{' '}
              {hrCatalog['Leave types'].detail.entitled_days != null
                ? `${Number(hrCatalog['Leave types'].detail.entitled_days).toFixed(1)} days`
                : '—'}
            </Text>
            <Text style={styles.meta}>Paid: {hrCatalog['Leave types'].detail.is_paid ? 'Yes' : 'No'}</Text>
            <Text style={styles.meta}>Active: {hrCatalog['Leave types'].detail.is_active ? 'Yes' : 'No'}</Text>
          </View>
        ) : null}

        {detailKind === 'hr_payroll_run' && hrCatalog['Payroll runs'].detail ? (
          <View style={{ marginTop: 8 }}>
            <Text style={{ ...outfit('medium', 14), color: colors.textPrimary }}>Payroll run</Text>
            <Text style={[styles.meta, { marginTop: 8 }]}>Reference: {hrCatalog['Payroll runs'].detail.ref}</Text>
            <Text style={styles.meta}>
              Status: {hrCatalog['Payroll runs'].detail.status_label || hrCatalog['Payroll runs'].detail.status || '—'}
            </Text>
            <Text style={styles.meta}>
              Period: {hrCatalog['Payroll runs'].detail.period_start ?? '—'} → {hrCatalog['Payroll runs'].detail.period_end ?? '—'}
            </Text>
            {hrCatalog['Payroll runs'].detail.processed_at ? (
              <Text style={styles.meta}>Processed: {hrCatalog['Payroll runs'].detail.processed_at}</Text>
            ) : null}
          </View>
        ) : null}

        {detailKind === 'payslip' && payslipDetail ? (
          <View style={{ marginTop: 20 }}>
            {activeDetailTabs ? <DetailTabBar tabs={activeDetailTabs} active={detailTab} onChange={setDetailTab} /> : null}
            {(!activeDetailTabs || detailTab === TAB_OVERVIEW) ? (
              <>
                <Text style={{ ...outfit('medium', 14), color: colors.textPrimary }}>Payslip</Text>
                <Text style={[styles.meta, { marginTop: 8 }]}>
                  Period: {payslipDetail.period_start ?? '—'} → {payslipDetail.period_end ?? '—'}
                </Text>
                <Text style={styles.meta}>Basic salary: TZS {payslipDetail.basic_salary.toFixed(2)}</Text>
                <Text style={styles.meta}>Gross: TZS {payslipDetail.gross_salary.toFixed(2)}</Text>
                <Text style={styles.meta}>Taxable income: TZS {payslipDetail.taxable_income.toFixed(2)}</Text>
                <Text style={styles.meta}>PAYE: TZS {payslipDetail.paye_amount.toFixed(2)}</Text>
                <Text style={styles.meta}>NSSF (employee): TZS {payslipDetail.nssf_employee.toFixed(2)}</Text>
                <Text style={styles.meta}>SDL: TZS {payslipDetail.sdl_amount.toFixed(2)}</Text>
                <Text style={styles.meta}>WCF: TZS {payslipDetail.wcf_amount.toFixed(2)}</Text>
                <Text style={styles.meta}>Total deductions: TZS {payslipDetail.total_deductions.toFixed(2)}</Text>
                <Text style={[styles.meta, { marginTop: 8, ...outfit('medium', 14), color: colors.emphasis }]}>
                  Net pay: TZS {payslipDetail.net_pay.toFixed(2)}
                </Text>
              </>
            ) : null}
            {(!activeDetailTabs || detailTab === TAB_LINES) ? (
              <>
                <Text style={{ ...outfit('medium', 14), color: colors.textPrimary, marginTop: activeDetailTabs ? 16 : 0 }}>Earnings & deductions</Text>
                {payslipDetail.lines.length === 0 ? (
                  <Text style={[styles.meta, { marginTop: 8 }]}>No line items on this payslip.</Text>
                ) : (
                  payslipDetail.lines.map((line) => (
                    <View
                      key={line.id}
                      style={{
                        marginTop: 8,
                        padding: 10,
                        borderRadius: 10,
                        backgroundColor: colors.surface,
                        borderWidth: 0.5,
                        borderColor: colors.borderSubtle,
                      }}
                    >
                      <Text style={styles.meta}>{line.label}</Text>
                      <Text style={{ ...outfit('medium', 13), color: colors.textPrimary, marginTop: 4 }}>
                        TZS {line.amount.toFixed(2)}
                        {line.type ? ` · ${line.type}` : ''}
                      </Text>
                    </View>
                  ))
                )}
              </>
            ) : null}
          </View>
        ) : null}

        {detailKind === 'master_unit' && unitDetail ? (
          <MasterDataDetailPresentation
            sections={[
              {
                title: 'Unit of measurement',
                fields: [
                  { label: 'UOM', value: unitDetail.uom },
                  { label: 'Status', value: unitDetail.status },
                  { label: 'Description', value: unitDetail.description },
                ],
              },
            ]}
          />
        ) : null}

        {detailKind === 'master_category' && categoryDetail ? (
          <MasterDataDetailPresentation
            sections={[
              {
                title: 'Category',
                fields: [
                  { label: 'Name', value: categoryDetail.name },
                  { label: 'Status', value: categoryDetail.status },
                ],
              },
            ]}
          />
        ) : null}

        {detailKind === 'master_bank' && bankMasterDetail ? (
          <MasterDataDetailPresentation
            sections={[
              {
                title: 'Bank',
                fields: [
                  { label: 'Name', value: bankMasterDetail.bank_name },
                  { label: 'Code', value: bankMasterDetail.bank_code },
                  { label: 'SWIFT', value: bankMasterDetail.swift_code },
                  { label: 'Status', value: bankMasterDetail.status },
                ],
              },
            ]}
          />
        ) : null}

        {detailKind === 'master_bank_branch' && bankBranchDetail ? (
          <MasterDataDetailPresentation
            sections={[
              {
                title: 'Bank branch',
                fields: [
                  { label: 'Branch', value: bankBranchDetail.branch_name },
                  { label: 'Branch code', value: bankBranchDetail.branch_code },
                  { label: 'Bank', value: bankBranchDetail.bank_name },
                  { label: 'Bank code', value: bankBranchDetail.bank_code },
                  { label: 'SWIFT', value: bankBranchDetail.swift_code },
                  { label: 'Status', value: bankBranchDetail.status },
                ],
              },
            ]}
          />
        ) : null}

        {detailKind === 'master_mobile_operator' && mobileOperatorDetail ? (
          <MasterDataDetailPresentation
            sections={[
              {
                title: 'Mobile operator',
                fields: [
                  { label: 'Name', value: mobileOperatorDetail.name },
                  { label: 'Code', value: mobileOperatorDetail.code },
                  { label: 'Status', value: mobileOperatorDetail.status },
                ],
              },
            ]}
          />
        ) : null}

        {detailKind === 'crm_contract' && crmContractDetail ? (
          <View style={{ marginTop: 8 }}>
            <Text style={{ ...outfit('medium', 14), color: colors.textPrimary }}>Contract</Text>
            <Text style={[styles.meta, { marginTop: 8 }]}>Ref: {crmContractDetail.ref}</Text>
            <Text style={styles.meta}>Customer: {crmContractDetail.customer_name}</Text>
            <Text style={styles.meta}>Type: {crmContractDetail.contract_type}</Text>
            <Text style={styles.meta}>Status: {crmContractDetail.status}</Text>
            <Text style={styles.meta}>
              Period: {crmContractDetail.start_date ?? '—'} → {crmContractDetail.end_date ?? '—'}
            </Text>
            <Text style={styles.meta}>Payment term (days): {crmContractDetail.payment_term}</Text>
            <Text style={styles.meta}>Currency: {crmContractDetail.currency || '—'}</Text>
          </View>
        ) : null}

        {detailKind === 'crm_quotation' && crmQuotationDetail ? (
          <View style={{ marginTop: 8 }}>
            {activeDetailTabs ? <DetailTabBar tabs={activeDetailTabs} active={detailTab} onChange={setDetailTab} /> : null}
            {(!activeDetailTabs || detailTab === TAB_OVERVIEW) ? (
              <>
                <Text style={{ ...outfit('medium', 14), color: colors.textPrimary }}>Quotation</Text>
                <Text style={[styles.meta, { marginTop: 8 }]}>Ref: {crmQuotationDetail.ref}</Text>
                <Text style={styles.meta}>Customer: {crmQuotationDetail.customer_name}</Text>
                <Text style={styles.meta}>Status: {crmQuotationDetail.status_label}</Text>
                <Text style={styles.meta}>Date: {crmQuotationDetail.quotation_date ?? '—'}</Text>
                <Text style={styles.meta}>Valid to: {crmQuotationDetail.valid_date ?? '—'}</Text>
                {crmQuotationDetail.contract_ref ? <Text style={styles.meta}>Contract: {crmQuotationDetail.contract_ref}</Text> : null}
                {crmQuotationDetail.description?.trim() ? (
                  <Text style={[styles.moduleBody, { marginTop: 10 }]}>{crmQuotationDetail.description.trim()}</Text>
                ) : null}
                <View
                  style={{
                    marginTop: 16,
                    borderRadius: 12,
                    borderWidth: 0.5,
                    borderColor: colors.borderSubtle,
                    backgroundColor: colors.surface,
                    overflow: 'hidden',
                  }}
                >
                  <Text
                    style={{
                      ...outfit('medium', 11),
                      color: colors.textMuted,
                      letterSpacing: 0.6,
                      textTransform: 'uppercase',
                      paddingHorizontal: 14,
                      paddingTop: 12,
                      paddingBottom: 4,
                    }}
                  >
                    Summary
                  </Text>
                  <View
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      paddingVertical: 10,
                      paddingHorizontal: 14,
                      borderTopWidth: 0.5,
                      borderTopColor: colors.borderSubtle,
                    }}
                  >
                    <Text style={{ ...outfit('regular', 13), color: colors.textSecondary }}>Subtotal (excl. VAT)</Text>
                    <Text style={{ ...outfit('medium', 13), color: colors.textPrimary }}>
                      {formatQuotationMoney(quotationNetExclVat(crmQuotationDetail))}
                    </Text>
                  </View>
                  <View
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      paddingVertical: 10,
                      paddingHorizontal: 14,
                      borderTopWidth: 0.5,
                      borderTopColor: colors.borderSubtle,
                    }}
                  >
                    <Text style={{ ...outfit('regular', 13), color: colors.textSecondary }}>VAT</Text>
                    <Text style={{ ...outfit('medium', 13), color: colors.textPrimary }}>
                      {formatQuotationMoney(crmQuotationDetail.total_vat)}
                    </Text>
                  </View>
                  <View
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      paddingVertical: 12,
                      paddingHorizontal: 14,
                      borderTopWidth: 0.5,
                      borderTopColor: colors.borderSubtle,
                      backgroundColor: 'rgba(13, 27, 62, 0.06)',
                    }}
                  >
                    <Text style={{ ...outfit('medium', 14), color: colors.emphasis }}>Total</Text>
                    <Text style={{ ...outfit('medium', 14), color: colors.emphasis }}>
                      {formatQuotationMoney(crmQuotationDetail.total_amount)}
                    </Text>
                  </View>
                </View>
                {crmQuotationDetail.can_approve ? (
                  <View style={{ marginTop: 20 }}>
                    <Text style={{ ...outfit('medium', 13), color: colors.textPrimary }}>Approval</Text>
                    <TextInput
                      style={{
                        marginTop: 8,
                        borderRadius: 10,
                        borderWidth: 0.5,
                        borderColor: colors.borderSubtle,
                        paddingHorizontal: 10,
                        paddingVertical: 8,
                        fontSize: 13,
                        color: colors.textPrimary,
                        minHeight: 44,
                        textAlignVertical: 'top',
                      }}
                      placeholder="Optional note"
                      placeholderTextColor={colors.textMuted}
                      multiline
                      value={quotationDecisionNote}
                      onChangeText={setQuotationDecisionNote}
                    />
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 12, gap: 8 }}>
                      <Pressable
                        onPress={confirmQuotationApprove}
                        style={{
                          paddingVertical: 10,
                          paddingHorizontal: 14,
                          borderRadius: 10,
                          backgroundColor: colors.statusApprovedBg,
                        }}
                      >
                        <Text style={{ ...outfit('medium', 13), color: colors.statusApprovedText }}>Approve</Text>
                      </Pressable>
                      <Pressable
                        onPress={confirmQuotationReject}
                        style={{
                          paddingVertical: 10,
                          paddingHorizontal: 14,
                          borderRadius: 10,
                          backgroundColor: colors.statusRejectedBg,
                        }}
                      >
                        <Text style={{ ...outfit('medium', 13), color: colors.statusRejectedText }}>Reject</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : null}
              </>
            ) : null}
            {(!activeDetailTabs || detailTab === TAB_LINES) ? (
              <>
                <Text style={{ ...outfit('medium', 14), color: colors.textPrimary }}>Line items</Text>
                {crmQuotationDetail.lines.length === 0 ? (
                  <Text style={[styles.emptyStateText, { marginTop: 8 }]}>No line items.</Text>
                ) : (
                  crmQuotationDetail.lines.map((line) => {
                    const lineAmt = quotationLineAmount(line);
                    return (
                      <View
                        key={line.id}
                        style={[
                          styles.approvalLineRow,
                          { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
                        ]}
                      >
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={styles.approvalType} numberOfLines={3}>
                            {line.item}
                          </Text>
                          <Text style={[styles.approvalOwner, { marginTop: 4 }]}>
                            {line.quantity} {line.unit || ''}
                            {line.category ? ` · ${line.category}` : ''}
                            {line.unit_price != null ? ` · @${formatQuotationMoney(line.unit_price)}` : ''}
                          </Text>
                        </View>
                        <Text style={{ ...outfit('medium', 13), color: colors.textPrimary, flexShrink: 0 }}>
                          {formatQuotationMoney(lineAmt)}
                        </Text>
                      </View>
                    );
                  })
                )}
              </>
            ) : null}
          </View>
        ) : null}

        <Pressable
          onPress={() => {
            if (moduleRoute === 'Approvals') {
              navigation.navigate('Approvals', {});
              return;
            }
            navigation.navigate('ModuleList', { moduleRoute });
          }}
          style={{
            marginTop: 24,
            paddingVertical: 14,
            borderRadius: 12,
            backgroundColor: colors.primaryNavy,
            alignItems: 'center',
          }}
        >
          <Text style={{ ...outfit('medium', 14), color: '#fff' }}>{moduleRoute === 'Approvals' ? 'Back to approvals' : 'Back to list'}</Text>
        </Pressable>

        {(!loadedBody || Boolean(webDocAction)) && detailKind !== 'portal_web_surface' ? (
          <Pressable
            onPress={() => void openWebRoot()}
            style={{ marginTop: 12, paddingVertical: 12, alignItems: 'center', borderRadius: 12, borderWidth: 0.5, borderColor: colors.borderSubtle }}
          >
            <Text style={{ ...outfit('medium', 14), color: colors.linkBlue }}>
              {webDocAction ? (webDocAction.isPdf ? 'Open PDF' : 'Open print view') : 'Open web ERP'}
            </Text>
            <Text style={{ ...outfit('regular', 12), color: colors.textMuted, marginTop: 4 }}>
              {webDocAction
                ? 'Open print/PDF or advanced actions on the full site.'
                : 'Sign in on the full site for print, PDF, and edits.'}
            </Text>
          </Pressable>
        ) : null}

        {moduleRoute !== 'Approvals' &&
        !loadedBody &&
        !financeDetail.isFinance &&
        !accountingDetail.isAccountingDetail &&
        !(webPathForPortalSurface(moduleRoute, portal) && !isAccountingApiListModule(moduleRoute) && !isFinanceReportMobileModule(moduleRoute)) ? (
          <Pressable
            onPress={() => navigation.navigate('ModuleWorkspace', { moduleRoute })}
            style={{ marginTop: 12, paddingVertical: 14, borderRadius: 12, borderWidth: 0.5, borderColor: colors.primaryNavy, alignItems: 'center' }}
          >
            <Text style={{ ...outfit('medium', 14), color: colors.emphasis }}>Open full workspace</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </View>
  );
}
