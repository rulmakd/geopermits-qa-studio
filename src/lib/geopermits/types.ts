export type ConditionOperator =
  | "IS"
  | "IS_NOT"
  | "EQUALS"
  | "NOT_EQUALS"
  | "EXISTS"
  | "NOT_EXISTS"
  | "CONTAINS"
  | "NOT_CONTAINS"
  | "GREATER_THAN"
  | "LESS_THAN"
  | "GREATER_THAN_OR_EQUAL"
  | "LESS_THAN_OR_EQUAL"
  | string;

export interface WorkflowCondition {
  Field: string;
  Operator: ConditionOperator;
  Value?: string | number | boolean | null;
  LogicalOperator?: "AND" | "OR" | string;
  ConditionMatch?: "All" | "Any" | string;
}

export interface FormulaOutput {
  Value?: string;
  Conditions?: WorkflowCondition[];
  IsOtherwise?: boolean;
  ConditionMatch?: "All" | "Any" | string;
  LogicalOperator?: "AND" | "OR" | string;
}

export interface FieldOption {
  Label: string;
  Value: string;
}

export interface TableCell {
  StaticText?: string | null;
  Entity?: FormField | null;
}

export interface TableRow {
  Cells: TableCell[];
}

export interface TableLayout {
  Rows: TableRow[];
}

export interface FormField {
  Name: string;
  Label?: string;
  Type: string;
  Required?: boolean;
  HelpText?: string | null;
  Content?: string | null;
  HTMLContent?: string | null;
  DBField?: string | null;
  DBTable?: string | null;
  MinValue?: number;
  MaxValue?: number;
  MinLength?: number;
  MaxLength?: number;
  MatchedTemplateCode?: string | null;
  Options?: FieldOption[] | null;
  ConditionallyVisible?: WorkflowCondition[] | null;
  ConditionallyRequired?: WorkflowCondition[] | null;
  ChildFields?: FormField[] | null;
  Fields?: FormField[] | null;
  TableLayout?: TableLayout | null;
  ExternalDataSourceType?: string | null;
  ExternalDataSourceActivityName?: string | null;
  ExternalDataSourceFieldName?: string | null;
  CanEditExternalValue?: boolean;
  AllowEdit?: boolean;
  FormulaOutputs?: FormulaOutput[] | null;
  ContractorTypes?: string[] | null;
  AllowNotListedOption?: boolean;
  AllowRegisterRenewOption?: boolean;
  OutputFormat?: string | null;
  DisplayFieldCode?: string | null;
  FileTypes?: string | null;
  RequireReview?: boolean;
  FeeRecipient?: string | null;
  FeeRecipientMode?: string | null;
  PaymentAccountName?: string | null;
  CustomListName?: string | null;
  VisibleToUser?: boolean;
  Multiline?: boolean;
  FeeType?: string | null;
}

export interface ActivityRoute {
  Name: string;
  ToActivity: string;
  Conditions?: WorkflowCondition[];
  RouteActivity?: string;
  IsOtherwise?: boolean;
  ConditionMatch?: "All" | "Any" | string;
  LogicalOperator?: "AND" | "OR" | string;
}

export interface WorkflowActivity {
  ActivityName: string;
  Type?: string;
  Description?: string | null;
  Required?: boolean;
  HelpText?: string | null;
  Routes?: ActivityRoute[];
  Fields?: FormField[];
  AutoContinue?: boolean;
  AutoSubmit?: boolean;
  VisibleToApplicant?: boolean;
  DocumentNameFormula?: FormulaOutput[];
  MigrationHTMLTemplate?: string;
  RoleRecipients?: string[];
  To?: string;
  CC?: string;
  BCC?: string;
  Subject?: string;
  Body?: string;
  EmailFooterName?: string;
  Category?: string;
  RoleName?: string;
  SendEmailToApplicant?: boolean;
  Reason?: string;
  AllowMultiplePayments?: boolean;
  NumberPrefixCriteria?: unknown;
  Attachments?: unknown;
  TargetWorkflowName?: string;
  ParentToChildMappings?: unknown;
  ResponsibleRole?: string;
}

export interface WorkflowDefinition {
  WorkflowDescription?: string;
  ApplicationDescriptionTemplate?: string;
  Department?: string;
  Activities: WorkflowActivity[];
  Categories?: string[];
  AutoVoidGoBeyondActivityName?: string;
  AutoVoidDaysUntilVoid?: number;
  NumberPrefix?: string;
  StartingNumber?: number;
  FixedClientApplicationNumberLength?: number;
  ResetClientAppNumberMonth?: number;
  ResetClientAppNumberDay?: number;
  EndActivityAutoSubmit?: boolean;
  VisibleToPublic?: boolean;
}

export type FormValue = string | number | boolean | string[] | UploadedFileMock | null | undefined;
export type FormValues = Record<string, FormValue>;

export interface UploadedFileMock {
  name: string;
  size: number;
  type: string;
}

export interface MockParcel {
  ParcelID: string;
  Address: string;
  City: string;
  State: string;
  Zip: string;
  OwnerName: string;
  OwnerAddress: string;
  OwnerCity: string;
  OwnerState: string;
  OwnerZip: string;
  OwnerPhone: string;
  OwnerEmail: string;
  Acres: string;
  Zoning: string;
  Map: string;
  Block: string;
  Lot: string;
  BookPage: string;
}

export interface MockContractor {
  id: string;
  BUSINESS_NAME: string;
  CONTACT_NAME: string;
  PROF_LIC_NUM: string;
  PROF_HIC_NUM: string;
  EMAIL: string;
  PHONE: string;
  ADDRESS: string;
  CITY: string;
  STATE: string;
  ZIP: string;
  TYPES: string[];
}

export interface DiagnosticIssue {
  id: string;
  severity: "error" | "warning" | "info";
  category: "schema" | "routing" | "conditions" | "formulas" | "template";
  title: string;
  message: string;
  activityName?: string;
  fieldName?: string;
  details?: string;
}

export interface ValidationReport {
  fileName: string;
  workflowName: string;
  department: string;
  generatedAt: string;
  summary: {
    errors: number;
    warnings: number;
    info: number;
    activitiesCount: number;
    fieldsCount: number;
    templatesCount: number;
    reachableCount: number;
    unreachableCount: number;
  };
  issues: DiagnosticIssue[];
}

export interface WorkflowSessionRecord {
  id: string;
  fileName: string;
  workflowName: string;
  department: string;
  applicationNumber: string;
  generatedNumber: string;
  status: "In Progress" | "Submitted" | "Issued" | "Denied" | "Completed";
  currentActivity: string;
  updatedAt: string;
  estimatedFee: number;
  values: FormValues;
}
