export type UserRole =
  | 'super_admin'
  | 'management'
  | 'staff'
  | 'instructor'
  | 'student'
  | 'customer';

export type AppRoute =
  | 'home'
  | 'services'
  | 'academy'
  | 'business-solutions'
  | 'software'
  | 'web-development'
  | 'cv-services'
  | 'interview-training'
  | 'business-analytics'
  | 'portfolio'
  | 'insights'
  | 'about'
  | 'contact'
  | 'privacy'
  | 'terms'
  | 'page'
  | 'customer-portal'
  | 'student-portal'
  | 'staff-portal'
  | 'management-portal';

export interface UserProfile {
  uid: string;
  fullName: string;
  email: string;
  phone: string;
  country: string;
  role: UserRole;
  department?: string;
  jobTitle?: string;
  staffId?: string;
  altPhone?: string;
  address?: string;
  employmentType?: 'Full-Time' | 'Part-Time' | 'Contract' | 'Remote' | 'Hybrid';
  startDate?: string;
  qualification?: string;
  bio?: string;
  responsibilities?: string;
  specifications?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  emergencyContactRelationship?: string;
  staffStatus?: 'pending_approval' | 'active' | 'on_leave' | 'suspended' | 'rejected';
  selectedCourseId?: string;
  studentId?: string;
  username?: string;
  studentApproved?: boolean;
  onboardingNotice?: string;
  passwordChangeRequired?: boolean;
  suspended?: boolean;
  emailVerified?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface StaffDirectoryRecord {
  id: string;
  staffId: string;
  fullName: string;
  email: string;
  role: 'staff' | 'instructor' | 'management';
  department: string;
  jobTitle: string;
  phone: string;
  altPhone?: string;
  country: string;
  address?: string;
  employmentType: 'Full-Time' | 'Part-Time' | 'Contract' | 'Remote' | 'Hybrid';
  startDate?: string;
  qualification?: string;
  bio?: string;
  responsibilities?: string;
  specifications?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  emergencyContactRelationship?: string;
  status: 'pending_approval' | 'active' | 'on_leave' | 'suspended' | 'rejected';
  linkedUid?: string;
  addedBy?: string;
  approvedBy?: string;
  approvedAt?: string;
  rejectionReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PromoVideoConfig {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  thumbnailUrl: string;
  videoUrl: string;
  ctaLabel: string;
  ctaRoute:
    | 'services'
    | 'academy'
    | 'business-solutions'
    | 'software'
    | 'web-development'
    | 'cv-services'
    | 'interview-training'
    | 'business-analytics'
    | 'portfolio'
    | 'insights'
    | 'contact';
  displayOrder: number;
}

export interface SocialLink {
  id: string;
  platform: string;
  label: string;
  url: string;
  active: boolean;
}

export interface TestimonialItem {
  id: string;
  name: string;
  role: string;
  organization: string;
  quote: string;
  outcome: string;
}

export interface CertificateTemplateConfig {
  academyTitle?: string;
  completionTitle?: string;
  completionSubtitle?: string;
  participationTitle?: string;
  participationSubtitle?: string;
  signatory1Name?: string;
  signatory1Title?: string;
  signatory2Name?: string;
  signatory2Title?: string;
  sealLabel?: string;
  verificationNote?: string;
  gradingKeyNote?: string;
}

export interface SiteSettings {
  companyName: string;
  tagline: string;
  officialEmail: string;
  whatsappNumber: string;
  officeAddress: string;
  logoUrl: string;
  primaryColor: string;
  accentColor: string;
  headingFont: string;
  bodyFont: string;
  heroHeadline: string;
  heroDescription: string;
  heroImageUrl: string;
  heroSectionOrder: string[];
  hiddenSections?: string[];
  aboutOverview: string;
  aboutMission: string;
  aboutVision: string;
  aboutValues: string[];
  whyChooseUs: string[];
  promoVideos: PromoVideoConfig[];
  socialLinks: SocialLink[];
  testimonials: TestimonialItem[];
  footerNote: string;
  seoTitle: string;
  seoDescription: string;
  navLabels: {
    services: string;
    academy: string;
    portfolio?: string;
    insights?: string;
    about: string;
    contact: string;
  };
  defaultGoogleMeetUrl?: string;
  defaultBookAuthor?: string;
  defaultLeadInstructor?: string;
  defaultLeadInstructorTitle?: string;
  catalogManaged?: boolean;
  removedCourseIds?: string[];
  removedServiceIds?: string[];
  removedProductIds?: string[];
  certificateTemplate?: CertificateTemplateConfig;
  draftMode?: boolean;
  updatedAt: string;
}

export interface SitePage {
  id: string;
  slug: string;
  title: string;
  summary: string;
  body: string;
  bannerUrl?: string;
  published: boolean;
  showInNav: boolean;
  navOrder: number;
  updatedAt: string;
}

export interface SiteRevision {
  id: string;
  label: string;
  savedBy: string;
  savedAt: string;
  settings: SiteSettings;
}

export interface PaymentAccount {
  id: string;
  bankName: string;
  accountName: string;
  accountNumber: string;
  instructions: string;
  active: boolean;
  displayOrder: number;
  updatedAt?: string;
}

export interface DomainExtension {
  id: string;
  extension: string;
  category: 'Global' | 'Technology' | 'Nigerian' | 'Business';
  registrationPrice: number;
  renewalPrice: number;
  transferPrice: number;
  profitMargin: number;
  currency: string;
  active: boolean;
  featured: boolean;
}

export interface DomainSearchResult {
  domain: string;
  baseLabel: string;
  extension: string;
  available: boolean | null;
  status: 'available' | 'registered' | 'unknown';
  method: string;
  details: string;
  price?: number;
}

export interface ServiceItem {
  id: string;
  title: string;
  category: 'Business Services' | 'Digital Services' | 'Educational Services';
  shortDescription: string;
  fullDescription: string;
  deliverables: string[];
  executionMaterials?: string[];
  deliveryChecklist?: string[];
  intakeQuestions?: string[];
  sopNotes?: string;
  resourceUrl?: string;
  price: number;
  currency: string;
  deliveryTime: string;
  imageUrl: string;
  published: boolean;
  featured?: boolean;
  updatedAt?: string;
}

export interface ProductItem {
  id: string;
  title: string;
  category: string;
  description: string;
  executionMaterials?: string[];
  deliveryChecklist?: string[];
  sopNotes?: string;
  resourceUrl?: string;
  price: number;
  currency: string;
  fileLabel: string;
  downloadUrl: string;
  imageUrl: string;
  published: boolean;
}

export interface CartItem {
  id: string;
  kind: 'service' | 'product' | 'course';
  title: string;
  subtitle?: string;
  price: number;
  currency: string;
  meta?: Record<string, string | number>;
}

export interface RegistrantContact {
  firstName: string;
  lastName: string;
  organization?: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  state?: string;
  postalCode?: string;
  country: string;
}

export type OrderStatus =
  | 'awaiting_payment'
  | 'pending_verification'
  | 'payment_confirmed'
  | 'funding_required'
  | 'processing'
  | 'verified'
  | 'registered'
  | 'rejected'
  | 'failed'
  | 'refund_pending'
  | 'in_progress'
  | 'completed';

export interface Order {
  id: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  items: CartItem[];
  subtotalAmount?: number;
  gatewayFee?: number;
  totalAmount: number;
  wholesaleCost?: number;
  markupAmount?: number;
  currency: string;
  paymentReference: string;
  paymentMethod?: 'bank_transfer' | 'paystack';
  gatewayReference?: string;
  selectedBankId?: string;
  selectedBankName?: string;
  selectedAccountNumber?: string;
  registrantContact?: RegistrantContact;
  status: OrderStatus;
  refundStatus?: 'none' | 'refund_pending' | 'refunded';
  refundReason?: string;
  evidenceName?: string;
  evidenceUrl?: string;
  paymentNote?: string;
  transactionRef?: string;
  adminNote?: string;
  createdAt: string;
  updatedAt: string;
}

export type DomainStatus =
  | 'pending_payment'
  | 'payment_confirmed'
  | 'funding_required'
  | 'processing'
  | 'pending_registrar'
  | 'pending_provisioning'
  | 'not_configured'
  | 'sandbox'
  | 'registered'
  | 'active'
  | 'transfer_pending'
  | 'renewal_due'
  | 'failed'
  | 'refund_pending'
  | 'suspended';

export interface DomainRecord {
  id: string;
  userId: string;
  ownerEmail?: string;
  orderId?: string;
  domainName: string;
  extension: string;
  action: 'register' | 'renew' | 'transfer';
  price: number;
  wholesaleCost?: number;
  markupAmount?: number;
  status: DomainStatus;
  registrantContact?: RegistrantContact;
  authCode?: string;
  transferDirection?: 'in' | 'out';
  autoRenew?: boolean;
  registrarProvider?: string;
  registrarOrderId?: string;
  dnsProvider?: string;
  dnsZoneId?: string;
  dnsVerified?: boolean;
  sslStatus?: 'active' | 'pending' | 'failed' | 'not_configured';
  nameservers?: string;
  cpanelUrl?: string;
  accessNotes?: string;
  lastCheckedAt?: string;
  errorMessage?: string;
  grantedBy?: string;
  grantedAt?: string;
  revoked?: boolean;
  registeredAt: string;
  expiresAt: string;
}

export type HostingAccountStatus =
  | 'pending_payment'
  | 'pending_provisioning'
  | 'not_configured'
  | 'sandbox'
  | 'active'
  | 'suspended'
  | 'failed';

export interface HostingPackage {
  id: string;
  name: string;
  description: string;
  monthlyPrice: number;
  annualPrice: number;
  renewalPrice: number;
  currency: string;
  storageGb: number;
  bandwidthGb: number;
  maxWebsites: number;
  maxSubdomains: number;
  emailHosting: boolean;
  sslIncluded: boolean;
  backupsIncluded: boolean;
  active: boolean;
  featured?: boolean;
  updatedAt: string;
}

export interface HostingAccount {
  id: string;
  userId: string;
  ownerEmail: string;
  orderId?: string;
  packageId: string;
  packageName: string;
  billingCycle: 'monthly' | 'annual';
  domainName: string;
  subdomains?: string[];
  provider: string;
  projectId?: string | null;
  deploymentUrl?: string | null;
  dnsTargetType?: 'A' | 'CNAME' | null;
  dnsTargetValue?: string | null;
  dnsVerified: boolean;
  sslStatus: 'active' | 'pending' | 'failed' | 'not_configured';
  storageLimitGb: number;
  storageUsedMb?: number;
  bandwidthLimitGb: number;
  bandwidthUsedGb?: number;
  maxWebsites: number;
  maxSubdomains: number;
  emailHosting: boolean;
  backupsIncluded: boolean;
  status: HostingAccountStatus;
  lastError?: string;
  lastCheckedAt?: string;
  createdAt: string;
  expiresAt: string;
  updatedAt: string;
}

export interface ProvisioningLog {
  id: string;
  domainName: string;
  orderId?: string;
  hostingAccountId?: string;
  step: string;
  status: 'completed' | 'not_configured' | 'pending_verification' | 'failed' | 'sandbox';
  message: string;
  actorEmail?: string;
  createdAt: string;
}

export interface CourseModule {
  id: string;
  title: string;
  summary: string;
  videoUrl?: string;
  durationMinutes: number;
}

export interface Course {
  id: string;
  title: string;
  category: string;
  level: 'Beginner' | 'Intermediate' | 'All Levels' | 'Executive';
  duration: string;
  fee: number;
  currency: string;
  summary: string;
  objectives: string[];
  modules: CourseModule[];
  instructorName: string;
  instructorTitle: string;
  instructorId?: string;
  bookAuthor?: string;
  textbookPages: number;
  customPdfUrl?: string;
  imageUrl?: string;
  published: boolean;
  restricted?: boolean;
  restrictionReason?: string;
}

export interface CoursePeer {
  id: string;
  uid: string;
  fullName: string;
  studentIdCode?: string;
  courseId: string;
  courseTitle: string;
  role: 'student' | 'staff' | 'instructor' | 'management' | 'super_admin';
  status: 'approved' | 'restricted' | 'revoked';
  joinedAt: string;
  updatedAt?: string;
}

export interface CourseStaffAssignment {
  id: string;
  courseId: string;
  courseTitle: string;
  staffUid: string;
  staffName: string;
  staffTitle?: string;
  department?: string;
  role: 'staff' | 'instructor' | 'management' | 'super_admin';
  active: boolean;
  assignedBy?: string;
  assignedAt: string;
  updatedAt: string;
}

export interface LibraryResource {
  id: string;
  title: string;
  category: 'Course Textbooks' | 'Reference Books' | 'Study Guides' | 'Lecture Notes' | 'Video Lessons' | 'Templates & Worksheets';
  author: string;
  courseId?: string;
  courseTitle?: string;
  description: string;
  resourceUrl: string;
  fileType?: 'PDF' | 'Video' | 'Link' | 'Slides' | 'Document';
  pages?: number;
  published: boolean;
  restricted?: boolean;
  uploadedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export type IdDocumentType =
  | 'NIN'
  | "Voter's Card"
  | 'International Passport'
  | "Driver's License"
  | 'National ID (International)'
  | 'Skipped / Manual Review';

export interface Enrollment {
  id: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  courseId: string;
  courseTitle: string;
  orderId?: string;
  status: 'pending_payment' | 'pending_approval' | 'approved' | 'rejected';
  feeVerified?: boolean;
  feePaymentReference?: string;
  studentIdCode?: string;
  studentUsername?: string;
  tempAccessCode?: string;
  // Comprehensive registration fields
  surname?: string;
  firstName?: string;
  middleName?: string;
  phone?: string;
  altPhone?: string;
  dateOfBirth?: string;
  gender?: string;
  nationality?: string;
  stateOfOrigin?: string;
  address?: string;
  occupation?: string;
  educationLevel?: string;
  learningMode?: 'Online Live' | 'Self-Paced' | 'Hybrid';
  reasonToJoin?: string;
  nextOfKinName?: string;
  nextOfKinRelationship?: string;
  nextOfKinPhone?: string;
  nextOfKinAddress?: string;
  idType?: IdDocumentType;
  idNumber?: string;
  idIssuingCountry?: string;
  idVerificationStatus?: 'not_provided' | 'pending_manual' | 'verified';
  // Academic progress & records
  completedModules?: string[];
  moduleScores?: Record<string, number>;
  progressPercent: number;
  examScore?: number;
  instructorFeedback?: string;
  certificateId?: string;
  transcriptIssuedAt?: string;
  accessRestricted?: boolean;
  restrictionReason?: string;
  approvedBy?: string;
  approvedAt?: string;
  assignedStaffIds?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface Certificate {
  id: string;
  certificateNumber: string;
  studentId: string;
  studentIdCode?: string;
  studentName: string;
  courseId: string;
  courseTitle: string;
  certificateType?: 'completion' | 'participation';
  duration?: string;
  grade: string;
  issuedBy: string;
  issuedAt: string;
}

export interface Assignment {
  id: string;
  courseId: string;
  courseTitle: string;
  title: string;
  instructions: string;
  dueDate: string;
  createdBy: string;
  createdAt: string;
}

export interface ClassSchedule {
  id: string;
  courseId: string;
  courseTitle: string;
  title: string;
  instructorName: string;
  platform: 'Jitsi Meet' | 'Google Meet' | 'Zoom';
  meetingUrl: string;
  recordedUrl?: string;
  scheduledAt: string;
  durationMinutes: number;
}

export interface ForumPost {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: string;
  courseId?: string;
  category: string;
  title: string;
  body: string;
  pinned?: boolean;
  replyCount: number;
  createdAt: string;
  updatedAt?: string;
}

export interface ForumReply {
  id: string;
  postId: string;
  authorId: string;
  authorName: string;
  authorRole: string;
  body: string;
  createdAt: string;
}

export interface DirectMessage {
  id: string;
  senderId: string;
  senderName: string;
  recipientId: string;
  recipientName: string;
  participants: string[];
  courseId?: string;
  courseTitle?: string;
  channel?: 'desk' | 'peer' | 'staff';
  subject: string;
  body: string;
  read: boolean;
  createdAt: string;
}

export interface StaffTask {
  id: string;
  assigneeId: string;
  assigneeName: string;
  department: string;
  title: string;
  description: string;
  priority: 'low' | 'medium' | 'high';
  status: 'todo' | 'in_progress' | 'submitted' | 'completed';
  dueDate: string;
  reportText?: string;
  updatedAt: string;
}

export type TicketChannel =
  | 'direct_email'
  | 'whatsapp_widget'
  | 'contact_form'
  | 'password_reset';

export interface SupportTicket {
  id: string;
  userId?: string;
  name: string;
  email: string;
  phone?: string;
  category: string;
  subject: string;
  message: string;
  channel?: TicketChannel;
  recipientEmail?: string;
  status: 'open' | 'in_review' | 'resolved';
  response?: string;
  repliedBy?: string;
  repliedAt?: string;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  body: string;
  type: 'payment' | 'academy' | 'task' | 'system';
  read: boolean;
  createdAt: string;
}

export interface BusinessDoc {
  id: string;
  docType: 'invoice' | 'quotation' | 'letter' | 'report' | 'spreadsheet';
  reference: string;
  title: string;
  clientName: string;
  clientEmail: string;
  notes: string;
  lineItems?: { description: string; qty: number; unitPrice: number }[];
  totalAmount: number;
  status: string;
  createdBy: string;
  createdAt: string;
}

export interface MediaAsset {
  id: string;
  title: string;
  type: 'image' | 'video' | 'pdf' | 'banner';
  url: string;
  notes?: string;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  actorId: string;
  actorEmail: string;
  action: string;
  target: string;
  details: string;
  createdAt: string;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  audience: 'all' | 'students' | 'staff' | 'customers';
  authorName: string;
  createdBy: string;
  createdAt: string;
}

export interface AssignmentSubmission {
  id: string;
  assignmentId: string;
  assignmentTitle: string;
  courseId: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  submissionText: string;
  attachmentUrl?: string;
  status: 'submitted' | 'graded';
  score?: number;
  feedback?: string;
  submittedAt: string;
  gradedAt?: string;
}

