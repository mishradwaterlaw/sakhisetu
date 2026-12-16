import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type Language = "en" | "kn" | "hi";

export const LANGUAGES: { code: Language; label: string; nativeLabel: string }[] = [
  { code: "en", label: "English", nativeLabel: "English" },
  { code: "kn", label: "Kannada", nativeLabel: "ಕನ್ನಡ" },
  { code: "hi", label: "Hindi", nativeLabel: "हिन्दी" },
];

const STORAGE_KEY = "sakhi.lang";

const en = {
  accountProfile: "Profile",
  basicInformation: "Basic information",
  personalDetails: "Personal details",
  editDetails: "Edit details",
  saveDetails: "Save changes",
  detailsSaved: "Changes saved",
  authLogin: "Sign in",
  authSignup: "Create a group",
  authLogout: "Log out",
  authIdentifier: "Username or email",
  authUsername: "Username",
  authEmail: "Email",
  authPassword: "Password",
  authName: "Leader name",
  authGroup: "Group name",
  authVillage: "Village",
  authPhone: "Leader phone number",
  authWait: "Loading…",
  authRetry: "Try again",
  authCredentials: "Check your username or email and password.",
  authDuplicate: "These account details are already registered.",
  // Brand & Shell
  tagline: "Women · Work · Enterprise",
  skipToContent: "Skip to content",
  workspace: "Workspace",
  assistedServices: "Assisted services",
  leaderDesk: "Leader desk",
  groupWorkspace: "Group workspace",
  groupLeader: "Group leader",
  searchWorkspace: "Search workspace…",
  searchPagesPlaceholder: "Search pages, orders, products, or members…",
  noResultsFor: "No results for “{query}”.",
  memberRecord: "Member record",
  retryConnection: "Retry connection",
  retry: "Retry",
  cancel: "Cancel",
  loadingWorkspace: "Loading your group’s workspace…",
  connectLedger: "Connect to the group ledger to view your workspace.",

  // Navigation
  navDashboard: "Dashboard",
  navOrders: "Orders",
  navProduction: "Production",
  navMembers: "Members",
  navCommunications: "Communications",
  navPayouts: "Payouts",
  navInsights: "Insights",
  navCafe: "JanAI Café",

  // Overview
  namaste: "Namaste",
  overviewSubtitle: "Here’s how your group’s work is coming along.",
  totalOrders: "Total orders",
  awaitingDraftReview: "{count} awaiting draft review",
  groupMembers: "Group members",
  currentlyInProduction: "{count} currently in production",
  qcPassed: "QC passed",
  ofAssignedUnits: "Of {count} assigned units",
  pendingPayouts: "Pending payouts",
  pendingPayoutBatches: "{count} pending payout batches",
  deliveryOutlook: "Delivery outlook",
  next4Weeks: "Next 4 weeks",
  next8Weeks: "Next 8 weeks",
  unitsDuePeriod: "units due in this period",
  unitsDueTooltip: "Units due by this date",
  quickActions: "Quick actions",
  createOrder: "Create order",
  createOrderDesc: "Enter the buyer’s request to create a draft for review.",
  enterNewDraft: "Enter a new draft",
  trackProduction: "Track production",
  reviewAssignedWork: "Review assigned work",
  openInbox: "Open inbox",
  reviewGroupMessages: "Review group messages",
  viewMembers: "View members",
  findMemberRecord: "Find a member record",
  recentOrders: "Recent orders",
  viewAllOrders: "View all orders",
  noOrdersYet: "No orders yet",
  createFirstOrder: "Create your first order",

  // Orders & Statuses
  ordersSubtitle: "Track customer orders from intake through quality review.",
  acrossYourGroup: "Across your group",
  draftReviewMetric: "Draft review",
  awaitingConfirmation: "Awaiting confirmation",
  inProductionMetric: "In production",
  workAllocated: "Work allocated",
  qualityReviewMetric: "Quality review",
  awaitingQcClearance: "Awaiting QC clearance",
  orderRegister: "Order register",
  simulateBuyerOrder: "Simulate buyer order",
  searchOrdersPlaceholder: "Search orders…",
  mostRecent: "Most recent",
  dueDate: "Due date",
  handoffApproved: "Work reassigned.",
  extensionRequested: "Delivery date change requested.",
  awaitingBuyer: "Waiting for the buyer to approve delivery on {date}.",
  transferTo: "Reassign work to",
  chooseReplacement: "Select a qualified member",
  capacityUnits: "Up to {count} units available",
  transferUnits: "Units to reassign",
  stillBlocked: "Blocked units after transfer · {count}",
  approveTransfer: "Approve reassignment",
  noReplacement: "No available member has the required skills, tools and time.",
  extensionDeclined: "Buyer declined the extension. The due date is unchanged.",
  requestExtension: "Ask buyer to extend delivery to {date}",
  extensionUnavailable: "An extension requires a buyer, a due date and no other pending request.",
  refreshRecovery: "Refresh recovery options",
  filterAllOrders: "All orders",
  filterDraft: "Draft",
  filterPlanning: "Planning",
  filterProduction: "Production",
  filterQuality: "Quality",
  noMatchingOrders: "No matching orders",
  tryDifferentFilter: "Try a different filter or create an order.",
  colOrder: "Order",
  colQuantity: "Quantity",
  colDueDate: "Due date",
  colStatus: "Status",
  productionOrder: "Production order",
  unitsCount: "{count} units",
  unscheduled: "Unscheduled",
  pending: "Pending",

  // Status badges
  statusDRAFT: "Draft review",
  statusCONFIRMED: "Confirmed",
  statusCOUNTER_OFFER_SENT: "Counter-offer sent",
  statusNEGOTIATING: "Negotiating",
  statusPRICING_APPROVED: "Price approved",
  statusALLOCATION_PROPOSED: "Plan proposed",
  statusALLOCATION_APPROVED: "Plan approved",
  statusIN_PRODUCTION: "In production",
  statusQC_PENDING: "Quality review",
  statusQC_CLEARED: "QC cleared",
  statusPAYOUT_PENDING: "Group review",
  statusPAYOUT_APPROVED: "Contest window",
  statusDISPUTED: "Disputed",
  statusDECLINED: "Declined",
  statusDISBURSED: "Disbursed",

  // Order Review
  orderDetails: "Order details",
  offerPerUnit: "Offer per unit",
  stageDraft: "Draft",
  stagePlanning: "Planning",
  stageProduction: "Production",
  stageQuality: "Quality",
  loadingOrderDetails: "Loading order details…",
  sourceMessage: "Source message",
  agreedUnitPriceLabel: "Agreed unit price (₹)",
  nextStep: "Next step",
  stepDraftHint: "Confirm extracted order details to proceed.",
  stepConfirmedHint: "Review the cost breakdown and approve a unit price.",
  stepPricingHint: "Generate a work allocation for this order.",
  stepAllocProposedHint: "Approve CP-SAT task allocation.",
  stepAllocApprovedHint: "Allocation active. Record QC below.",
  stepQcClearedHint: "All items passed QC. Initiate payout batch.",
  initiatePayout: "Initiate payout",
  payoutInitiatedToast: "Payout batch initiated",
  confirmOrder: "Confirm Order",
  checkMinPrice: "Check minimum price",
  approvePrice: "Approve price",
  approvePriceTitle: "Approve unit price?",
  confirmPrice: "Confirm price",
  buyerRevisedOfferLabel: "Buyer revised offer (₹/unit)",
  recordBuyerRevisedOffer: "Record buyer revised offer",
  generateWorkPlan: "Generate work plan",
  approveAllocation: "Approve Allocation",
  confidencePct: "{pct}% confidence",
  spanLabel: "Span",
  missing: "Missing",
  none: "none",
  workAllocation: "Work allocation",
  leaderControls: "leader controls",
  addMember: "+ Add member",
  whySuggested: "Why suggested",
  hideReason: "Hide reason",
  remove: "Remove",
  openBlockersRecovery: "Open Blockers — Recovery Options",
  unitsRemaining: "{count} units remaining",

  // Leader Panels & Forms
  groupProtection: "Group protection",
  underpricingCaught: "Underpricing caught",
  recoveryActionsResolved: "Recovery actions resolved",
  buyer: "Buyer",
  product: "Product",
  quantityUnits: "Quantity (units)",
  offerPerUnitRs: "Offer per unit (₹)",
  dueInDays: "Due in (days)",
  creating: "Creating…",
  createDraftOrder: "Create draft order",
  addBuyer: "Add new buyer",
  saveBuyer: "Save buyer",
  memberProduction: "Member production",
  loadingMemberStatuses: "Loading member statuses...",
  noActiveMembers: "No active SHG members found.",
  colMember: "Member",
  colPassedAssigned: "Passed / Assigned",
  colWorkloadPref: "Workload Pref",
  liveNOT_STARTED: "Not started",
  liveIN_PROGRESS: "In progress",
  liveBLOCKED: "Blocked",
  liveSUBMITTED: "Submitted",
  qualityChecks: "Quality checks",
  rubricLabel: "Rubric",
  rotatingQcReviewer: "Rotating QC Reviewer:",
  agreedReferenceRubric: "Agreed Reference Rubric",
  flagEscalateNote: "Flag / Escalate Note",
  pass: "Pass",
  flag: "Flag",
  noActiveAssignmentsQc: "No active assignments to inspect yet.",
  supplierQuotesTitle: "Supplier quotes and counter-offer",
  compareSuppliers: "Compare Suppliers",
  draftCounterOffer: "Draft Counter-Offer",
  draftCustomQuote: "Draft custom quote anyway",
  copyCounterOffer: "Copy counter-offer",
  sendCounterOfferBuyer: "Send counter-offer to buyer",
  sending: "Sending...",
  bankSummaryTitle: "Bank-Ready Creditworthiness Summary",
  previewSummary: "Preview Summary",
  recordConsentShare: "Record Per-Member Consent & Share",
  sharing: "Sharing...",
  completedTotalOrders: "Completed / Total orders",
  groupQualityScore: "Group quality score",
  groupDisbursed: "Group disbursed",
  bankSummaryHint: "Preview group creditworthiness history and record per-member consent before sharing with a bank.",

  // Production page
  productionSubtitle: "Follow assigned work, quality checks, and open blockers.",
  openBlockers: "Open blockers",
  noOpenBlockers: "No open production blockers.",

  // Members page
  registerMember: "Add member",
  memberRegistered: "Member added.",
  totalMembers: "Total members",
  skilledMembers: "Skilled members",
  allMembers: "All members",
  memberSkills: "Skills",
  recentJoins: "Recent joins",
  pastMonth: "Registered in the past 30 days",
  searchMembers: "Search by name or skill",
  allSkills: "All skills",
  allWorkStatuses: "All statuses",
  noMemberMatches: "No matching members",
  clearFilters: "Clear filters",
  noMemberSkills: "No skills recorded",
  memberTools: "Tools",
  memberAvailability: "Daily availability",
  minutesPerDay: "{count} min per day",
  availabilityMinutes: "Available minutes per day",
  memberRole: "Role",
  registeredOn: "Registered",
  contactChannel: "Contact channel",
  openMemberThread: "Open conversation",
  emptyThread: "No messages yet",
  noMemberThread: "No conversation yet",
  recentAssignments: "Recent work",
  noAssignments: "No assignments yet",
  backToMembers: "Back to members",
  memberFullName: "Full name",
  capabilityHint: "Separate entries with commas",
  memberPhoneConflict: "This phone number is already registered.",
  invalidMemberPhone: "Enter a 10-digit Indian number or include the country code.",
  workProposed: "Proposed",
  workApproved: "Approved",
  workCompleted: "Completed",
  workReassigned: "Reassigned",
  workOverridden: "Overridden",
  membersSubtitle: "Review individual work records, earnings, and notices.",
  memberRecordSubtitle: "Every member can view or hear her own work & pay record anytime.",
  disbursedBalance: "Disbursed balance",
  hearBalance: "Hear Balance",
  replayableNoticesTitle: "Replayable Notices & Earnings Read-Backs",
  noNoticesYet: "No notices recorded yet.",
  groupDecision: "GROUP DECISION",
  yourIndividualRecord: "YOUR INDIVIDUAL RECORD",
  replay: "Replay",
  privateCoachingTitle: "Private Coaching Notes (Visible Only to You)",

  // Communications
  commsSubtitle: "Coordinate with your members across WhatsApp and voice calls.",
  tabWhatsapp: "WhatsApp",
  tabVoiceCalls: "Voice calls",
  assignedWork: "Assigned work",
  sandboxWhatsapp: "Sandbox · WhatsApp simulated",
  sandboxVoice: "Sandbox · Call simulated",
  playCallPreview: "Play simulated call",
  stopCallPreview: "Stop playback",
  callPreviewError: "Couldn’t play this call. Check that your browser supports speech and an English voice is installed on this device, then try again.",
  cafePickupReady: "Ready for Café pickup",
  tabAnnouncements: "Announcements",
  tabMore: "More",
  draftAnnouncement: "Draft announcement",
  draftAnnouncementDesc: "Prepare a group update and copy it when you’re ready to share.",
  groupAnnouncements: "Group announcements",
  noGroupNoticesYet: "No group notices yet",
  noGroupNoticesDesc: "Your group’s payout review and approval notices will appear here.",
  searchConversations: "Search conversations…",
  filterAll: "All",
  filterOrders: "Orders",
  filterTasks: "Tasks",
  filterGeneral: "General",
  noConversations: "No conversations",
  conversationHistory: "Conversation history",
  selectConversationPrompt: "Select a conversation to see messages and related orders.",
  today: "Today",
  yesterday: "Yesterday",
  relatedOrders: "Related orders",
  reviewWorkPlan: "Review work plan",
  linkAnOrder: "Link an order",
  viewParticipants: "View participants",
  onboardBuyer: "Onboard buyer",
  needsReview: "Needs review",
  replyDraft: "Reply draft",
  announcementDraft: "Announcement draft",

  // Payouts & Insights
  payoutsSubtitle: "Review group payout batches and their contest windows.",
  payoutBatches: "Payout batches",
  noPayoutBatchesYet: "No payout batches yet",
  noPayoutBatchesDesc: "Group payouts will appear here when a batch is initiated.",
  evaluateContestWindow: "Evaluate contest window",
  evaluateWindowTitle: "Evaluate contest window?",
  evaluateWindowDesc:
    "The ledger can disburse this approved batch if its window has elapsed and there are no open contests.",
  evaluateWindowBtn: "Evaluate window",
  insightsSubtitle: "Track the financial impact and running costs of your group’s operations.",
  operatingCost: "Operating cost",

  // JanAI Cafe
  cafeSubtitle: "Record a member’s spoken update with their consent.",
  assistedEntry: "Assisted entry",
  assistedEntryDesc: "For members without a phone. Always confirm member consent first.",
  cafeStep1: "1. Member phone or ID",
  cafeStep2: "2. What is the member reporting?",
  intentNewOrder: "New Order",
  reportBlocker: "Report blocker",
  blockerReported: "Blocker reported",
  blockerAssignment: "Order and task",
  chooseAssignment: "Select the affected assignment",
  blockerCompleted: "Completed",
  blockerAffected: "Affected units",
  blockerReason: "Reason",
  chooseReason: "Choose a reason",
  blockerEquipment: "Machine or equipment issue",
  blockerMaterials: "Material shortage",
  blockerPersonal: "Health or personal emergency",
  blockerQuality: "Quality issue",
  blockerPower: "Power or infrastructure issue",
  blockerOther: "Other",
  blockerDetails: "Additional details",
  intentFinished: "Finished Work",
  cafeStep3: "3. Details spoken by member",
  cafeConsentLabel: "Member is physically present and gave explicit consent to log this entry on her behalf.",
  submitting: "Submitting…",
  submitConsentedEntry: "Submit consented entry",

  // Language selector
  languageLabel: "Language",

  // Additional UI strings & dynamic labels
  loadingImpactMetrics: "Loading impact metrics...",
  loadingNotices: "Loading notices…",
  loadingConversation: "Loading conversation…",
  loadingEllipsis: "Loading…",
  earlierMessages: "Earlier messages",
  backToConversations: "Back to conversations",
  conversationDetails: "Conversation details",
  participantsAndOrders: "Participants and related orders",
  participants: "Participants",
  chooseAnOrder: "Choose an order",
  groupOrder: "Group order",
  orderFallback: "Order",
  linking: "Linking…",
  linkOrder: "Link order",
  manualEntries: "Manual entries",
  conversationTopics: "Conversation topics",
  unreadLabel: "{count} unread",
  writeAnnouncementPlaceholder: "Write an announcement draft…",
  draftReplyPlaceholder: "Draft a reply…",
  draftCopied: "Draft copied.",
  selectDraftToCopy: "Select the draft text to copy it.",
  privateDraftNotice: "Private draft in this tab · No messages sent",
  copyDraft: "Copy draft",
  draftAvailableTab: "Draft is available until you leave this view.",
  onboardBuyerDesc: "Confirm the sender’s details to release this message from quarantine.",
  buyerName: "Buyer name",
  phoneNumber: "Phone number",
  confirmBuyer: "Confirm buyer",
  couldNotOnboardBuyer: "Could not onboard buyer.",
  buyerOnboarded: "Buyer onboarded.",
  toteSeamSample: "Tote seam sample",
  toteSeamDesc: "Photo from the demo workshop conversation.",
  enlargePhoto: "Enlarge tote seam photo",
  notOnQcRotationNotice:
    "Only a selected reviewer can record quality decisions.",
  onRotation: "On rotation",
  buyerOfferMeetsMvp:
    "Buyer offer ({offer}/unit) meets or exceeds minimum viable price ({mvp}/unit). Ready to approve price.",
  offeredWord: "offered",
  insufficientPricingData:
    "Can't compute a reliable cost basis for this product yet; add catalogue pricing before drafting a counter-offer.",
  comparingQuotes: "Comparing supplier quotes...",
  noSupplierQuotes: "No supplier quotes are available for this material.",
  compareMaterialCosts: "Compare material costs and delivery times.",
  colSupplier: "Supplier",
  colUnitPrice: "Unit Price",
  colTotalCost: "Total Cost",
  colDelivery: "Delivery",
  daysCount: "{count} days",
  reviewCounterOfferWording: "Review the wording, then copy the counter-offer for the buyer.",
  counterOfferCopied: "Counter-offer copied.",
  counterOfferSentWaiting: "Counter-offer sent. Waiting for buyer revised offer.",
  counterOfferSentToast: "Counter-offer sent to buyer.",
  perMemberConsentSummary:
    "Per-member consent: {consented} / {required} contributing members consented · {guarantee}",
  sharedWithBankNotice: "Shared with {target} ({count} per-member ConsentEvents verified).",
  cannotComputeCostBasis: "Can't compute a reliable cost basis for this product yet ({note}).",
  missingCatalogueData: "missing catalogue data",
  mvpLine: "MVP: ₹{mvp}/unit ({rec})",
  materialLabel: "Material",
  labourLabel: "Labour",
  overheadLabel: "Overhead",
  marginLabel: "Margin",
  orderTasksFallback: "Order tasks",
  suggestedLabel: "Suggested",
  noRequirement: "no {item}",
  adjustmentNotePlaceholder: "Optional note for this adjustment",
  approveOption: "Approve Option {letter}: {summary}",
  recoveryOptionApproved: "Recovery Option {letter} approved.",
  qualityDecisionRecorded: "Quality decision recorded.",
  simulatedOrderToast: "Simulated buyer order received.",
  unverifiedContact: "Unverified contact",
  groupConversation: "Group conversation",
  membersCount: "{count} members",
  demoTag: "Demo",
  conversationTag: "Conversation",
  channelWhatsapp: "WhatsApp",
  channelVoice: "Voice calls",
  channelCafe: "JanAI Café",
  channelManual: "Manual entry",
  fieldProduct: "Product",
  fieldQuantity: "Quantity",
  fieldOfferedPrice: "Offered price",
  fieldDueDate: "Due date",
  stepCut: "Cut",
  stepStitch: "Stitch",
  stepCheckAndPack: "Check and pack",
  memberBalanceSpeech: "{name}, your verified balance is {amount} rupees.",
  cafeExamplePlaceholder: "e.g., Finished 15 cotton tote bags",
  recordedTrace: "Recorded ({status}) • Trace {traceId}",
  unitsShort: "u",
  minutesShort: "m",
  minutesPerDayShort: "min/day",
  stepCounterOfferHint: "Record the buyer’s revised offer when received.",
  stepNegotiatingHint: "Review the latest offer or approve the agreed unit price.",
  goToQc: "Go to QC",
  allocationProgressUnits: "{allocated} / {total} units",
  unitsLeftShort: "({count} left)",
  unitsOverShort: "({count} over)",
  colStep: "Step",
  colAssigned: "Assigned",
  colPassed: "Passed",
  colTime: "Est. time",
  solverAlternativesLabel: "Alternatives",
  collapseSidebar: "Collapse navigation",
  expandSidebar: "Expand navigation",
  openNavigation: "Open navigation",
  qcPassedProgress: "{passed} / {assigned} passed",
  unitsToPassLabel: "Units passed",
  recordPass: "Record pass",
  allUnitsPassed: "All passed",
  unitsFlaggedLabel: "Units flagged",
  flagReasonPlaceholder: "Reason for flagging (e.g., uneven seam allowance)",
  confirmFlag: "Confirm flag",
  flaggedSummary: "Flagged {count} unit(s): {reason}",
  couldNotLoadWorkspace: "Could not load the workspace.",
  actionFailed: "Action failed.",
  couldNotUpdateOrder: "Could not update order.",
  failedSubmit: "Failed to submit",
  failedCreateDraft: "Failed to create draft order",
  failedRecordQc: "Failed to record QC",
  failedLoadQuotes: "Failed to load supplier quotes",
  failedDraftCounterOffer: "Failed to draft counter-offer",
  failedSendCounterOffer: "Failed to send counter-offer",
  failedLoadBankSummary: "Failed to load bank summary",
  failedShareBankSummary: "Failed to share bank summary",
  assignMemberAria: "Assign member for {step} ({member})",
  decreaseUnitsAria: "Decrease units for {member}",
  increaseUnitsAria: "Increase units for {member}",
  unitsForAria: "Units for {member}",
  newMemberForAria: "New member for {step}",
  sentCounterOfferLabel: "Sent counter-offer",
  flagReasonRequired: "Please enter a reason for flagging.",
  declineOrder: "Decline order",
  declineOrderTitle: "Decline this order?",
  declineOrderDesc: "The order will be marked as declined and will not enter production.",
  confirmDecline: "Decline order",
  acceptOrder: "Accept order",
  stepAcceptOrderHint: "Price is fixed. Accept the order to proceed to work planning.",
};

export type TranslationKey = keyof typeof en;

const kn: Record<TranslationKey, string> = {
  accountProfile: "ಪ್ರೊಫೈಲ್",
  basicInformation: "ಮೂಲ ಮಾಹಿತಿ",
  personalDetails: "ವೈಯಕ್ತಿಕ ವಿವರಗಳು",
  editDetails: "ವಿವರಗಳನ್ನು ಸಂಪಾದಿಸಿ",
  saveDetails: "ಬದಲಾವಣೆಗಳನ್ನು ಉಳಿಸಿ",
  detailsSaved: "ಬದಲಾವಣೆಗಳನ್ನು ಉಳಿಸಲಾಗಿದೆ",
  authLogin: "ಲಾಗಿನ್ ಮಾಡಿ",
  authSignup: "ಗುಂಪು ರಚಿಸಿ",
  authLogout: "ಲಾಗ್ ಔಟ್",
  authIdentifier: "ಬಳಕೆದಾರ ಹೆಸರು ಅಥವಾ ಇಮೇಲ್",
  authUsername: "ಬಳಕೆದಾರ ಹೆಸರು",
  authEmail: "ಇಮೇಲ್",
  authPassword: "ಗುಪ್ತಪದ",
  authName: "ನಾಯಕರ ಹೆಸರು",
  authGroup: "ಗುಂಪಿನ ಹೆಸರು",
  authVillage: "ಗ್ರಾಮ",
  authPhone: "ನಾಯಕರ ಫೋನ್ ಸಂಖ್ಯೆ",
  authWait: "ಲೋಡ್ ಆಗುತ್ತಿದೆ…",
  authRetry: "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ",
  authCredentials: "ಬಳಕೆದಾರ ಹೆಸರು ಅಥವಾ ಇಮೇಲ್ ಮತ್ತು ಗುಪ್ತಪದ ಪರಿಶೀಲಿಸಿ.",
  authDuplicate: "ಈ ಖಾತೆಯ ವಿವರಗಳು ಈಗಾಗಲೇ ನೋಂದಣಿಯಾಗಿವೆ.",
  tagline: "ಮಹಿಳೆಯರು · ಕೆಲಸ · ಉದ್ಯಮ",
  skipToContent: "ವಿಷಯಕ್ಕೆ ಹೋಗಿ",
  workspace: "ಕಾರ್ಯಕ್ಷೇತ್ರ",
  assistedServices: "ಸಹಾಯ ಸೇವೆಗಳು",
  leaderDesk: "ನಾಯಕಿಯರ ಮೇಜು",
  groupWorkspace: "ಗುಂಪಿನ ಕಾರ್ಯಕ್ಷೇತ್ರ",
  groupLeader: "ಗುಂಪಿನ ನಾಯಕಿ",
  searchWorkspace: "ಕಾರ್ಯಕ್ಷೇತ್ರ ಹುಡುಕಿ…",
  searchPagesPlaceholder: "ಪುಟಗಳು, ಆರ್ಡರ್‌ಗಳು, ಉತ್ಪನ್ನಗಳು ಅಥವಾ ಸದಸ್ಯರನ್ನು ಹುಡುಕಿ…",
  noResultsFor: "“{query}” ಗೆ ಯಾವುದೇ ಫಲಿತಾಂಶಗಳಿಲ್ಲ.",
  memberRecord: "ಸದಸ್ಯರ ದಾಖಲೆ",
  retryConnection: "ಮತ್ತೆ ಸಂಪರ್ಕಿಸಿ",
  retry: "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ",
  cancel: "ರದ್ದುಮಾಡಿ",
  loadingWorkspace: "ನಿಮ್ಮ ಗುಂಪಿನ ಕಾರ್ಯಕ್ಷೇತ್ರವನ್ನು ಲೋಡ್ ಮಾಡಲಾಗುತ್ತಿದೆ…",
  connectLedger: "ನಿಮ್ಮ ಕಾರ್ಯಕ್ಷೇತ್ರವನ್ನು ನೋಡಲು ಗುಂಪಿನ ಲೆಡ್ಜರ್‌ಗೆ ಸಂಪರ್ಕಿಸಿ.",

  navDashboard: "ಡ್ಯಾಶ್‌ಬೋರ್ಡ್",
  navOrders: "ಆರ್ಡರ್‌ಗಳು",
  navProduction: "ಉತ್ಪಾದನೆ",
  navMembers: "ಸದಸ್ಯರು",
  navCommunications: "ಸಂವಹನ",
  navPayouts: "ಪಾವತಿಗಳು",
  navInsights: "ಒಳನೋಟಗಳು",
  navCafe: "ಜನಎಐ ಕೆಫೆ",

  namaste: "ನಮಸ್ಕಾರ",
  overviewSubtitle: "ನಿಮ್ಮ ಗುಂಪಿನ ಕೆಲಸ ಹೇಗೆ ಸಾಗುತ್ತಿದೆ ಎಂಬುದು ಇಲ್ಲಿದೆ.",
  totalOrders: "ಒಟ್ಟು ಆರ್ಡರ್‌ಗಳು",
  awaitingDraftReview: "{count} ಕರಡು ಪರಿಶೀಲನೆಗೆ ಬಾಕಿ ಇವೆ",
  groupMembers: "ಗುಂಪಿನ ಸದಸ್ಯರು",
  currentlyInProduction: "ಪ್ರಸ್ತುತ {count} ಉತ್ಪಾದನೆಯಲ್ಲಿ",
  qcPassed: "ಗುಣಮಟ್ಟ ತೇರ್ಗಡೆ",
  ofAssignedUnits: "ನಿಯೋಜಿತ {count} ಘಟಕಗಳಲ್ಲಿ",
  pendingPayouts: "ಬಾಕಿ ಪಾವತಿಗಳು",
  pendingPayoutBatches: "{count} ಪಾವತಿ ಬ್ಯಾಚ್‌ಗಳು ಬಾಕಿ ಇವೆ",
  deliveryOutlook: "ವಿತರಣಾ ಮುನ್ನೋಟ",
  next4Weeks: "ಮುಂದಿನ 4 ವಾರಗಳು",
  next8Weeks: "ಮುಂದಿನ 8 ವಾರಗಳು",
  unitsDuePeriod: "ಈ ಅವಧಿಯಲ್ಲಿ ಬಾಕಿ ಇರುವ ಘಟಕಗಳು",
  unitsDueTooltip: "ಈ ದಿನಾಂಕದೊಳಗೆ ಸಲ್ಲಿಸಬೇಕಾದ ಘಟಕಗಳು",
  quickActions: "ತ್ವರಿತ ಕ್ರಿಯೆಗಳು",
  createOrder: "ಆರ್ಡರ್ ರಚಿಸಿ",
  createOrderDesc: "ಪರಿಶೀಲನೆಗಾಗಿ ಕರಡು ರಚಿಸಲು ಖರೀದಿದಾರರ ವಿನಂತಿಯನ್ನು ನಮೂದಿಸಿ.",
  enterNewDraft: "ಹೊಸ ಕರಡು ನಮೂದಿಸಿ",
  trackProduction: "ಉತ್ಪಾದನೆ ಟ್ರ್ಯಾಕ್ ಮಾಡಿ",
  reviewAssignedWork: "ನಿಯೋಜಿತ ಕೆಲಸ ಪರಿಶೀಲಿಸಿ",
  openInbox: "ಇನ್‌ಬಾಕ್ಸ್ ತೆರೆಯಿರಿ",
  reviewGroupMessages: "ಗುಂಪಿನ ಸಂದೇಶಗಳನ್ನು ಪರಿಶೀಲಿಸಿ",
  viewMembers: "ಸದಸ್ಯರನ್ನು ನೋಡಿ",
  findMemberRecord: "ಸದಸ್ಯರ ದಾಖಲೆ ಹುಡುಕಿ",
  recentOrders: "ಇತ್ತೀಚಿನ ಆರ್ಡರ್‌ಗಳು",
  viewAllOrders: "ಎಲ್ಲಾ ಆರ್ಡರ್‌ಗಳನ್ನು ನೋಡಿ",
  noOrdersYet: "ಇನ್ನೂ ಯಾವುದೇ ಆರ್ಡರ್‌ಗಳಿಲ್ಲ",
  createFirstOrder: "ನಿಮ್ಮ ಮೊದಲ ಆರ್ಡರ್ ರಚಿಸಿ",

  ordersSubtitle: "ಸ್ವೀಕಾರದಿಂದ ಗುಣಮಟ್ಟ ಪರಿಶೀಲನೆಯವರೆಗೆ ಗ್ರಾಹಕರ ಆರ್ಡರ್‌ಗಳನ್ನು ಟ್ರ್ಯಾಕ್ ಮಾಡಿ.",
  acrossYourGroup: "ನಿಮ್ಮ ಗುಂಪಿನಾದ್ಯಂತ",
  draftReviewMetric: "ಕರಡು ಪರಿಶೀಲನೆ",
  awaitingConfirmation: "ದೃಢೀಕರಣಕ್ಕಾಗಿ ಕಾಯುತ್ತಿದೆ",
  inProductionMetric: "ಉತ್ಪಾದನೆಯಲ್ಲಿ",
  workAllocated: "ಕೆಲಸ ಹಂಚಿಕೆಯಾಗಿದೆ",
  qualityReviewMetric: "ಗುಣಮಟ್ಟ ಪರಿಶೀಲನೆ",
  awaitingQcClearance: "QC ಅನುಮೋದನೆಗಾಗಿ ಕಾಯುತ್ತಿದೆ",
  orderRegister: "ಆರ್ಡರ್ ನೋಂದಣಿ",
  simulateBuyerOrder: "ಖರೀದಿದಾರರ ಆರ್ಡರ್ ಪರೀಕ್ಷಿಸಿ",
  searchOrdersPlaceholder: "ಆರ್ಡರ್‌ಗಳನ್ನು ಹುಡುಕಿ…",
  mostRecent: "ಇತ್ತೀಚಿನವು",
  dueDate: "ಅಂತಿಮ ದಿನಾಂಕ",
  handoffApproved: "ಕೆಲಸ ಮರುಹಂಚಲಾಗಿದೆ.",
  extensionRequested: "ದಿನಾಂಕ ಬದಲಾವಣೆಗೆ ವಿನಂತಿಸಲಾಗಿದೆ.",
  awaitingBuyer: "{date} ವಿತರಣೆಗೆ ಖರೀದಿದಾರರ ಅನುಮೋದನೆಗಾಗಿ ಕಾಯಲಾಗುತ್ತಿದೆ.",
  transferTo: "ಕೆಲಸವನ್ನು ಮರುಹಂಚಿ",
  chooseReplacement: "ಅರ್ಹ ಸದಸ್ಯರನ್ನು ಆಯ್ಕೆಮಾಡಿ",
  capacityUnits: "{count} ಘಟಕಗಳವರೆಗೆ ಲಭ್ಯ",
  transferUnits: "ಮರುಹಂಚಬೇಕಾದ ಘಟಕಗಳು",
  stillBlocked: "ಮರುಹಂಚಿಕೆಯ ನಂತರ ಬಾಕಿ ಇರುವ ತಡೆಗಟ್ಟಿದ ಘಟಕಗಳು · {count}",
  approveTransfer: "ಮರುಹಂಚಿಕೆ ಅನುಮೋದಿಸಿ",
  noReplacement: "ಅಗತ್ಯ ಕೌಶಲ್ಯ, ಉಪಕರಣ ಮತ್ತು ಸಮಯವಿರುವ ಸದಸ್ಯರು ಲಭ್ಯವಿಲ್ಲ.",
  extensionDeclined: "ಖರೀದಿದಾರರು ವಿಸ್ತರಣೆಯನ್ನು ನಿರಾಕರಿಸಿದ್ದಾರೆ. ದಿನಾಂಕ ಬದಲಾಗಿಲ್ಲ.",
  requestExtension: "ವಿತರಣೆಯನ್ನು {date} ರವರೆಗೆ ವಿಸ್ತರಿಸಲು ಖರೀದಿದಾರರನ್ನು ಕೇಳಿ",
  extensionUnavailable: "ವಿಸ್ತರಣೆಗೆ ಖರೀದಿದಾರರು ಮತ್ತು ದಿನಾಂಕ ಅಗತ್ಯ. ಮತ್ತೊಂದು ವಿನಂತಿ ಬಾಕಿ ಇರಬಾರದು.",
  refreshRecovery: "ಪರಿಹಾರ ಆಯ್ಕೆಗಳನ್ನು ನವೀಕರಿಸಿ",
  filterAllOrders: "ಎಲ್ಲಾ ಆರ್ಡರ್‌ಗಳು",
  filterDraft: "ಕರಡು",
  filterPlanning: "ಯೋಜನೆ",
  filterProduction: "ಉತ್ಪಾದನೆ",
  filterQuality: "ಗುಣಮಟ್ಟ",
  noMatchingOrders: "ಹೊಂದಿಕೆಯಾಗುವ ಆರ್ಡರ್‌ಗಳಿಲ್ಲ",
  tryDifferentFilter: "ಬೇರೆ ಫಿಲ್ಟರ್ ಪ್ರಯತ್ನಿಸಿ ಅಥವಾ ಆರ್ಡರ್ ರಚಿಸಿ.",
  colOrder: "ಆರ್ಡರ್",
  colQuantity: "ಪ್ರಮಾಣ",
  colDueDate: "ಅಂತಿಮ ದಿನಾಂಕ",
  colStatus: "ಸ್ಥಿತಿ",
  productionOrder: "ಉತ್ಪಾದನಾ ಆರ್ಡರ್",
  unitsCount: "{count} ಘಟಕಗಳು",
  unscheduled: "ನಿಗದಿಯಾಗಿಲ್ಲ",
  pending: "ಬಾಕಿ ಇದೆ",

  statusDRAFT: "ಕರಡು ಪರಿಶೀಲನೆ",
  statusCONFIRMED: "ದೃಢೀಕರಿಸಲಾಗಿದೆ",
  statusCOUNTER_OFFER_SENT: "ಪ್ರತಿ-ಪ್ರಸ್ತಾವನೆ ಕಳುಹಿಸಲಾಗಿದೆ",
  statusNEGOTIATING: "ಮಾತುಕತೆ ನಡೆಯುತ್ತಿದೆ",
  statusPRICING_APPROVED: "ಬೆಲೆ ಅನುಮೋದಿತ",
  statusALLOCATION_PROPOSED: "ಯೋಜನೆ ಪ್ರಸ್ತಾವಿತ",
  statusALLOCATION_APPROVED: "ಯೋಜನೆ ಅನುಮೋದಿತ",
  statusIN_PRODUCTION: "ಉತ್ಪಾದನೆಯಲ್ಲಿ",
  statusQC_PENDING: "ಗುಣಮಟ್ಟ ಪರಿಶೀಲನೆ",
  statusQC_CLEARED: "QC ಪೂರ್ಣಗೊಂಡಿದೆ",
  statusPAYOUT_PENDING: "ಗುಂಪಿನ ಪರಿಶೀಲನೆ",
  statusPAYOUT_APPROVED: "ಆಕ್ಷೇಪಣೆ ಅವಧಿ",
  statusDISPUTED: "ವಿವಾದಿತ",
  statusDECLINED: "ನಿರಾಕರಿಸಲಾಗಿದೆ",
  statusDISBURSED: "ಪಾವತಿಸಲಾಗಿದೆ",

  orderDetails: "ಆರ್ಡರ್ ವಿವರಗಳು",
  offerPerUnit: "ಪ್ರತಿ ಘಟಕದ ದರ",
  stageDraft: "ಕರಡು",
  stagePlanning: "ಯೋಜನೆ",
  stageProduction: "ಉತ್ಪಾದನೆ",
  stageQuality: "ಗುಣಮಟ್ಟ",
  loadingOrderDetails: "ಆರ್ಡರ್ ವಿವರಗಳನ್ನು ಲೋಡ್ ಮಾಡಲಾಗುತ್ತಿದೆ…",
  sourceMessage: "ಮೂಲ ಸಂದೇಶ",
  agreedUnitPriceLabel: "ಒಪ್ಪಿದ ಘಟಕ ಬೆಲೆ (₹)",
  nextStep: "ಮುಂದಿನ ಹಂತ",
  stepDraftHint: "ಮುಂದುವರಿಯಲು ಹೊರತೆಗೆದ ಆರ್ಡರ್ ವಿವರಗಳನ್ನು ದೃಢೀಕರಿಸಿ.",
  stepConfirmedHint: "ವೆಚ್ಚದ ವಿವರವನ್ನು ಪರಿಶೀಲಿಸಿ ಮತ್ತು ಘಟಕ ಬೆಲೆಯನ್ನು ಅನುಮೋದಿಸಿ.",
  stepPricingHint: "ಈ ಆರ್ಡರ್‌ಗಾಗಿ ಕೆಲಸದ ಹಂಚಿಕೆಯನ್ನು ರಚಿಸಿ.",
  stepAllocProposedHint: "CP-SAT ಕಾರ್ಯ ಹಂಚಿಕೆಯನ್ನು ಅನುಮೋದಿಸಿ.",
  stepAllocApprovedHint: "ಹಂಚಿಕೆ ಸಕ್ರಿಯವಾಗಿದೆ. ಕೆಳಗೆ QC ದಾಖಲಿಸಿ.",
  stepQcClearedHint: "ಎಲ್ಲಾ ವಸ್ತುಗಳು QC ಪಾಸ್ ಆಗಿವೆ. ಪಾವತಿ ಬ್ಯಾಚ್ ಪ್ರಾರಂಭಿಸಿ.",
  initiatePayout: "ಪಾವತಿ ಪ್ರಾರಂಭಿಸಿ",
  payoutInitiatedToast: "ಪಾವತಿ ಬ್ಯಾಚ್ ಪ್ರಾರಂಭಿಸಲಾಗಿದೆ",
  confirmOrder: "ಆರ್ಡರ್ ದೃಢೀಕರಿಸಿ",
  checkMinPrice: "ಕನಿಷ್ಠ ಬೆಲೆ ಪರಿಶೀಲಿಸಿ",
  approvePrice: "ಬೆಲೆ ಅನುಮೋದಿಸಿ",
  approvePriceTitle: "ಘಟಕ ಬೆಲೆಯನ್ನು ಅನುಮೋದಿಸುವುದೇ?",
  confirmPrice: "ಬೆಲೆ ದೃಢೀಕರಿಸಿ",
  buyerRevisedOfferLabel: "ಖರೀದಿದಾರರ ಪರಿಷ್ಕೃತ ದರ (₹/ಘಟಕ)",
  recordBuyerRevisedOffer: "ಪರಿಷ್ಕೃತ ದರ ದಾಖಲಿಸಿ",
  generateWorkPlan: "ಕೆಲಸದ ಯೋಜನೆ ರಚಿಸಿ",
  approveAllocation: "ಹಂಚಿಕೆ ಅನುಮೋದಿಸಿ",
  confidencePct: "{pct}% ವಿಶ್ವಾಸ",
  spanLabel: "ಭಾಗ",
  missing: "ಕಾಣೆಯಾಗಿದೆ",
  none: "ಯಾವುದೂ ಇಲ್ಲ",
  workAllocation: "ಕೆಲಸದ ಹಂಚಿಕೆ",
  leaderControls: "ನಾಯಕಿಯ ನಿಯಂತ್ರಣ",
  addMember: "+ ಸದಸ್ಯರನ್ನು ಸೇರಿಸಿ",
  whySuggested: "ಏಕೆ ಸೂಚಿಸಲಾಗಿದೆ",
  hideReason: "ಕಾರಣ ಮರೆಮಾಡಿ",
  remove: "ತೆಗೆದುಹಾಕಿ",
  openBlockersRecovery: "ತೆರೆದ ತಡೆಗಳು — ಪರಿಹಾರ ಆಯ್ಕೆಗಳು",
  unitsRemaining: "{count} ಘಟಕಗಳು ಬಾಕಿ ಇವೆ",

  groupProtection: "ಗುಂಪಿನ ರಕ್ಷಣೆ",
  underpricingCaught: "ಕಡಿಮೆ ಬೆಲೆ ಪತ್ತೆ",
  recoveryActionsResolved: "ಪರಿಹರಿಸಿದ ತಡೆಗಳು",
  buyer: "ಖರೀದಿದಾರರು",
  product: "ಉತ್ಪನ್ನ",
  quantityUnits: "ಪ್ರಮಾಣ (ಘಟಕಗಳು)",
  offerPerUnitRs: "ಪ್ರತಿ ಘಟಕದ ದರ (₹)",
  dueInDays: "ಬಾಕಿ ದಿನಗಳು",
  creating: "ರಚಿಸಲಾಗುತ್ತಿದೆ…",
  createDraftOrder: "ಕರಡು ಆರ್ಡರ್ ರಚಿಸಿ",
  addBuyer: "ಹೊಸ ಖರೀದಿದಾರರನ್ನು ಸೇರಿಸಿ",
  saveBuyer: "ಖರೀದಿದಾರರನ್ನು ಉಳಿಸಿ",
  memberProduction: "ಸದಸ್ಯರ ಉತ್ಪಾದನೆ",
  loadingMemberStatuses: "ಸದಸ್ಯರ ಸ್ಥಿತಿಯನ್ನು ಲೋಡ್ ಮಾಡಲಾಗುತ್ತಿದೆ...",
  noActiveMembers: "ಸಕ್ರಿಯ ಸದಸ್ಯರು ಕಂಡುಬಂದಿಲ್ಲ.",
  colMember: "ಸದಸ್ಯರು",
  colPassedAssigned: "ತೇರ್ಗಡೆ / ನಿಯೋಜಿತ",
  colWorkloadPref: "ಕೆಲಸದ ಆದ್ಯತೆ",
  liveNOT_STARTED: "ಪ್ರಾರಂಭಿಸಿಲ್ಲ",
  liveIN_PROGRESS: "ಪ್ರಗತಿಯಲ್ಲಿದೆ",
  liveBLOCKED: "ತಡೆಯಾಗಿದೆ",
  liveSUBMITTED: "ಸಲ್ಲಿಸಲಾಗಿದೆ",
  qualityChecks: "ಗುಣಮಟ್ಟ ತಪಾಸಣೆ",
  rubricLabel: "ಮಾನದಂಡ",
  rotatingQcReviewer: "ಸರದಿ QC ಪರಿಶೀಲಕರು:",
  agreedReferenceRubric: "ಒಪ್ಪಿದ ಉಲ್ಲೇಖ ಮಾನದಂಡ",
  flagEscalateNote: "ದೋಷ / ಮೇಲ್ಮನವಿ ಟಿಪ್ಪಣಿ",
  pass: "ತೇರ್ಗಡೆ",
  flag: "ಗುರುತಿಸಿ",
  noActiveAssignmentsQc: "ಪರಿಶೀಲಿಸಲು ಸಕ್ರಿಯ ಕಾರ್ಯಗಳಿಲ್ಲ.",
  supplierQuotesTitle: "ಪೂರೈಕೆದಾರರ ದರಗಳು ಮತ್ತು ಪ್ರತಿ-ಪ್ರಸ್ತಾವನೆ",
  compareSuppliers: "ಪೂರೈಕೆದಾರರನ್ನು ಹೋಲಿಸಿ",
  draftCounterOffer: "ಪ್ರತಿ-ಪ್ರಸ್ತಾವನೆ ಕರಡು",
  draftCustomQuote: "ಹಾಗಿದ್ದರೂ ಕಸ್ಟಮ್ ದರ ರಚಿಸಿ",
  copyCounterOffer: "ಪ್ರತಿ-ಪ್ರಸ್ತಾವನೆ ನಕಲಿಸಿ",
  sendCounterOfferBuyer: "ಖರೀದಿದಾರರಿಗೆ ಪ್ರತಿ-ಪ್ರಸ್ತಾವನೆ ಕಳುಹಿಸಿ",
  sending: "ಕಳುಹಿಸಲಾಗುತ್ತಿದೆ...",
  bankSummaryTitle: "ಬ್ಯಾಂಕ್-ಸಿದ್ಧ ವಿಶ್ವಾಸಾರ್ಹತೆಯ ಸಾರಾಂಶ",
  previewSummary: "ಸಾರಾಂಶ ನೋಡಿ",
  recordConsentShare: "ಸದಸ್ಯರ ಒಪ್ಪಿಗೆ ದಾಖಲಿಸಿ ಮತ್ತು ಹಂಚಿಕೊಳ್ಳಿ",
  sharing: "ಹಂಚಿಕೊಳ್ಳಲಾಗುತ್ತಿದೆ...",
  completedTotalOrders: "ಪೂರ್ಣಗೊಂಡ / ಒಟ್ಟು ಆರ್ಡರ್‌ಗಳು",
  groupQualityScore: "ಗುಂಪಿನ ಗುಣಮಟ್ಟದ ಅಂಕ",
  groupDisbursed: "ಗುಂಪಿಗೆ ವಿತರಿಸಿದ ಮೊತ್ತ",
  bankSummaryHint: "ಬ್ಯಾಂಕ್‌ನೊಂದಿಗೆ ಹಂಚಿಕೊಳ್ಳುವ ಮೊದಲು ಗುಂಪಿನ ಇತಿಹಾಸವನ್ನು ಪರಿಶೀಲಿಸಿ ಮತ್ತು ಸದಸ್ಯರ ಒಪ್ಪಿಗೆ ದಾಖಲಿಸಿ.",

  productionSubtitle: "ನಿಯೋಜಿತ ಕೆಲಸ, ಗುಣಮಟ್ಟ ತಪಾಸಣೆ ಮತ್ತು ತೆರೆದ ತಡೆಗಳನ್ನು ಅನುಸರಿಸಿ.",
  openBlockers: "ತೆರೆದ ತಡೆಗಳು",
  noOpenBlockers: "ಯಾವುದೇ ತೆರೆದ ಉತ್ಪಾದನಾ ತಡೆಗಳಿಲ್ಲ.",

  registerMember: "ಸದಸ್ಯರನ್ನು ಸೇರಿಸಿ",
  memberRegistered: "ಸದಸ್ಯರನ್ನು ಸೇರಿಸಲಾಗಿದೆ.",
  totalMembers: "ಒಟ್ಟು ಸದಸ್ಯರು",
  skilledMembers: "ಕೌಶಲ್ಯ ಹೊಂದಿದ ಸದಸ್ಯರು",
  allMembers: "ಎಲ್ಲ ಸದಸ್ಯರು",
  memberSkills: "ಕೌಶಲ್ಯಗಳು",
  recentJoins: "ಹೊಸ ಸದಸ್ಯರು",
  pastMonth: "ಕಳೆದ 30 ದಿನಗಳಲ್ಲಿ ನೋಂದಾಯಿಸಿದವರು",
  searchMembers: "ಹೆಸರು ಅಥವಾ ಕೌಶಲ್ಯದಿಂದ ಹುಡುಕಿ",
  allSkills: "ಎಲ್ಲ ಕೌಶಲ್ಯಗಳು",
  allWorkStatuses: "ಎಲ್ಲ ಸ್ಥಿತಿಗಳು",
  noMemberMatches: "ಹೊಂದಿಕೆಯಾಗುವ ಸದಸ್ಯರು ಇಲ್ಲ",
  clearFilters: "ಫಿಲ್ಟರ್‌ಗಳನ್ನು ತೆರವುಗೊಳಿಸಿ",
  noMemberSkills: "ಕೌಶಲ್ಯಗಳನ್ನು ದಾಖಲಿಸಿಲ್ಲ",
  memberTools: "ಉಪಕರಣಗಳು",
  memberAvailability: "ದಿನದ ಲಭ್ಯತೆ",
  minutesPerDay: "ದಿನಕ್ಕೆ {count} ನಿಮಿಷ",
  availabilityMinutes: "ದಿನಕ್ಕೆ ಲಭ್ಯವಿರುವ ನಿಮಿಷಗಳು",
  memberRole: "ಪಾತ್ರ",
  registeredOn: "ನೋಂದಣಿ ದಿನಾಂಕ",
  contactChannel: "ಸಂಪರ್ಕ ಮಾಧ್ಯಮ",
  openMemberThread: "ಸಂಭಾಷಣೆ ತೆರೆಯಿರಿ",
  emptyThread: "ಇನ್ನೂ ಸಂದೇಶಗಳಿಲ್ಲ",
  noMemberThread: "ಇನ್ನೂ ಸಂಭಾಷಣೆ ಇಲ್ಲ",
  recentAssignments: "ಇತ್ತೀಚಿನ ಕೆಲಸ",
  noAssignments: "ಇನ್ನೂ ಕೆಲಸ ನಿಯೋಜಿಸಿಲ್ಲ",
  backToMembers: "ಸದಸ್ಯರ ಪಟ್ಟಿಗೆ ಹಿಂತಿರುಗಿ",
  memberFullName: "ಪೂರ್ಣ ಹೆಸರು",
  capabilityHint: "ನಮೂದುಗಳನ್ನು ಅಲ್ಪವಿರಾಮದಿಂದ ಬೇರ್ಪಡಿಸಿ",
  memberPhoneConflict: "ಈ ಫೋನ್ ಸಂಖ್ಯೆ ಈಗಾಗಲೇ ನೋಂದಾಯಿಸಲಾಗಿದೆ.",
  invalidMemberPhone: "ಭಾರತದ 10 ಅಂಕಿಯ ಸಂಖ್ಯೆ ಅಥವಾ ದೇಶದ ಕೋಡ್ ಸಹಿತ ಸಂಖ್ಯೆ ನಮೂದಿಸಿ.",
  workProposed: "ಪ್ರಸ್ತಾವಿತ",
  workApproved: "ಅನುಮೋದಿತ",
  workCompleted: "ಪೂರ್ಣಗೊಂಡಿದೆ",
  workReassigned: "ಮರುನಿಯೋಜಿತ",
  workOverridden: "ಬದಲಾಯಿಸಲಾಗಿದೆ",
  membersSubtitle: "ವೈಯಕ್ತಿಕ ಕೆಲಸದ ದಾಖಲೆಗಳು, ಗಳಿಕೆ ಮತ್ತು ಸೂಚನೆಗಳನ್ನು ಪರಿಶೀಲಿಸಿ.",
  memberRecordSubtitle: "ಪ್ರತಿಯೊಬ್ಬ ಸದಸ್ಯರೂ ತಮ್ಮ ಕೆಲಸ ಮತ್ತು ಪಾವತಿ ದಾಖಲೆಯನ್ನು ಯಾವಾಗ ಬೇಕಾದರೂ ನೋಡಬಹುದು ಅಥವಾ ಕೇಳಬಹುದು.",
  disbursedBalance: "ಪಾವತಿಸಿದ ಬಾಕಿ",
  hearBalance: "ಬಾಕಿ ಕೇಳಿ",
  replayableNoticesTitle: "ಮರು-ಕೇಳಬಹುದಾದ ಸೂಚನೆಗಳು ಮತ್ತು ಗಳಿಕೆ ವಿವರ",
  noNoticesYet: "ಇನ್ನೂ ಯಾವುದೇ ಸೂಚನೆಗಳು ದಾಖಲಾಗಿಲ್ಲ.",
  groupDecision: "ಗುಂಪಿನ ನಿರ್ಧಾರ",
  yourIndividualRecord: "ನಿಮ್ಮ ವೈಯಕ್ತಿಕ ದಾಖಲೆ",
  replay: "ಮತ್ತೆ ಕೇಳಿ",
  privateCoachingTitle: "ಖಾಸಗಿ ಮಾರ್ಗದರ್ಶನ ಟಿಪ್ಪಣಿಗಳು (ನಿಮಗೆ ಮಾತ್ರ ಗೋಚರ)",

  commsSubtitle: "ವಾಟ್ಸಾಪ್ ಮತ್ತು ಧ್ವನಿ ಕರೆಗಳ ಮೂಲಕ ಸದಸ್ಯರೊಂದಿಗೆ ಸಮನ್ವಯ ಸಾಧಿಸಿ.",
  tabWhatsapp: "ವಾಟ್ಸಾಪ್",
  tabVoiceCalls: "ಧ್ವನಿ ಕರೆಗಳು",
  assignedWork: "ನಿಯೋಜಿಸಿದ ಕೆಲಸ",
  sandboxWhatsapp: "ಸ್ಯಾಂಡ್‌ಬಾಕ್ಸ್ · ವಾಟ್ಸಾಪ್ ಅನುಕರಣೆ",
  sandboxVoice: "ಸ್ಯಾಂಡ್‌ಬಾಕ್ಸ್ · ಕರೆ ಅನುಕರಣೆ",
  playCallPreview: "ಪ್ರಾಯೋಗಿಕ ಕರೆ ಕೇಳಿ",
  stopCallPreview: "ನಿಲ್ಲಿಸಿ",
  callPreviewError: "ಕರೆ ಕೇಳಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ಬ್ರೌಸರ್ ಧ್ವನಿಯನ್ನು ಬೆಂಬಲಿಸುತ್ತದೆಯೇ ಮತ್ತು ಸಾಧನದಲ್ಲಿ ಇಂಗ್ಲಿಷ್ ಧ್ವನಿ ಸ್ಥಾಪಿಸಲಾಗಿದೆಯೇ ಎಂದು ಪರಿಶೀಲಿಸಿ.",
  cafePickupReady: "ಕೆಫೆಯಲ್ಲಿ ಪಡೆಯಲು ಸಿದ್ಧ",
  tabAnnouncements: "ಪ್ರಕಟಣೆಗಳು",
  tabMore: "ಇನ್ನಷ್ಟು",
  draftAnnouncement: "ಪ್ರಕಟಣೆ ಕರಡು",
  draftAnnouncementDesc: "ಗುಂಪಿನ ನವೀಕರಣವನ್ನು ಸಿದ್ಧಪಡಿಸಿ ಮತ್ತು ಹಂಚಿಕೊಳ್ಳಲು ಸಿದ್ಧವಾದಾಗ ನಕಲಿಸಿ.",
  groupAnnouncements: "ಗುಂಪಿನ ಪ್ರಕಟಣೆಗಳು",
  noGroupNoticesYet: "ಇನ್ನೂ ಯಾವುದೇ ಗುಂಪಿನ ಸೂಚನೆಗಳಿಲ್ಲ",
  noGroupNoticesDesc: "ನಿಮ್ಮ ಗುಂಪಿನ ಪಾವತಿ ಪರಿಶೀಲನೆ ಮತ್ತು ಅನುಮೋದನೆ ಸೂಚನೆಗಳು ಇಲ್ಲಿ ಕಾಣಿಸುತ್ತವೆ.",
  searchConversations: "ಸಂಭಾಷಣೆಗಳನ್ನು ಹುಡುಕಿ…",
  filterAll: "ಎಲ್ಲಾ",
  filterOrders: "ಆರ್ಡರ್‌ಗಳು",
  filterTasks: "ಕಾರ್ಯಗಳು",
  filterGeneral: "ಸಾಮಾನ್ಯ",
  noConversations: "ಸಂಭಾಷಣೆಗಳಿಲ್ಲ",
  conversationHistory: "ಸಂಭಾಷಣೆ ಇತಿಹಾಸ",
  selectConversationPrompt: "ಸಂದೇಶಗಳು ಮತ್ತು ಸಂಬಂಧಿತ ಆರ್ಡರ್‌ಗಳನ್ನು ನೋಡಲು ಸಂಭಾಷಣೆಯನ್ನು ಆಯ್ಕೆಮಾಡಿ.",
  today: "ಇಂದು",
  yesterday: "ನಿನ್ನೆ",
  relatedOrders: "ಸಂಬಂಧಿತ ಆರ್ಡರ್‌ಗಳು",
  reviewWorkPlan: "ಕೆಲಸದ ಯೋಜನೆ ಪರಿಶೀಲಿಸಿ",
  linkAnOrder: "ಆರ್ಡರ್ ಲಿಂಕ್ ಮಾಡಿ",
  viewParticipants: "ಭಾಗವಹಿಸುವವರನ್ನು ನೋಡಿ",
  onboardBuyer: "ಖರೀದಿದಾರರನ್ನು ಸೇರಿಸಿ",
  needsReview: "ಪರಿಶೀಲನೆ ಅಗತ್ಯ",
  replyDraft: "ಉತ್ತರ ಕರಡು",
  announcementDraft: "ಪ್ರಕಟಣೆ ಕರಡು",

  payoutsSubtitle: "ಗುಂಪಿನ ಪಾವತಿ ಬ್ಯಾಚ್‌ಗಳು ಮತ್ತು ಅವುಗಳ ಆಕ್ಷೇಪಣೆ ಅವಧಿಗಳನ್ನು ಪರಿಶೀಲಿಸಿ.",
  payoutBatches: "ಪಾವತಿ ಬ್ಯಾಚ್‌ಗಳು",
  noPayoutBatchesYet: "ಇನ್ನೂ ಯಾವುದೇ ಪಾವತಿ ಬ್ಯಾಚ್‌ಗಳಿಲ್ಲ",
  noPayoutBatchesDesc: "ಬ್ಯಾಚ್ ಪ್ರಾರಂಭಿಸಿದಾಗ ಗುಂಪಿನ ಪಾವತಿಗಳು ಇಲ್ಲಿ ಕಾಣಿಸುತ್ತವೆ.",
  evaluateContestWindow: "ಆಕ್ಷೇಪಣೆ ಅವಧಿ ಪರಿಶೀಲಿಸಿ",
  evaluateWindowTitle: "ಆಕ್ಷೇಪಣೆ ಅವಧಿಯನ್ನು ಪರಿಶೀಲಿಸುವುದೇ?",
  evaluateWindowDesc:
    "ಅವಧಿ ಮುಗಿದಿದ್ದರೆ ಮತ್ತು ಯಾವುದೇ ತೆರೆದ ಆಕ್ಷೇಪಣೆಗಳಿಲ್ಲದಿದ್ದರೆ ಲೆಡ್ಜರ್ ಈ ಅನುಮೋದಿತ ಬ್ಯಾಚ್ ಅನ್ನು ಪಾವತಿಸಬಹುದು.",
  evaluateWindowBtn: "ಅವಧಿ ಪರಿಶೀಲಿಸಿ",
  insightsSubtitle: "ನಿಮ್ಮ ಗುಂಪಿನ ಕಾರ್ಯಾಚರಣೆಯ ಆರ್ಥಿಕ ಪರಿಣಾಮ ಮತ್ತು ವೆಚ್ಚಗಳನ್ನು ಟ್ರ್ಯಾಕ್ ಮಾಡಿ.",
  operatingCost: "ಕಾರ್ಯಾಚರಣೆ ವೆಚ್ಚ",

  cafeSubtitle: "ಸದಸ್ಯರ ಒಪ್ಪಿಗೆಯೊಂದಿಗೆ ಅವರ ಮೌಖಿಕ ನವೀಕರಣವನ್ನು ದಾಖಲಿಸಿ.",
  assistedEntry: "ಸಹಾಯ ಪ್ರವೇಶ",
  assistedEntryDesc: "ಫೋನ್ ಇಲ್ಲದ ಸದಸ್ಯರಿಗಾಗಿ. ಮೊದಲು ಸದಸ್ಯರ ಒಪ್ಪಿಗೆಯನ್ನು ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ.",
  cafeStep1: "1. ಸದಸ್ಯರ ಫೋನ್ ಅಥವಾ ಐಡಿ",
  cafeStep2: "2. ಸದಸ್ಯರು ಏನನ್ನು ವರದಿ ಮಾಡುತ್ತಿದ್ದಾರೆ?",
  intentNewOrder: "ಹೊಸ ಆರ್ಡರ್",
  reportBlocker: "ತಡೆ ವರದಿ ಮಾಡಿ",
  blockerReported: "ತಡೆ ದಾಖಲಾಗಿದೆ",
  blockerAssignment: "ಆರ್ಡರ್ ಮತ್ತು ಕೆಲಸ",
  chooseAssignment: "ತೊಂದರೆಯಾದ ಕೆಲಸವನ್ನು ಆಯ್ಕೆಮಾಡಿ",
  blockerCompleted: "ಪೂರ್ಣಗೊಂಡಿದೆ",
  blockerAffected: "ಬಾಧಿತ ಘಟಕಗಳು",
  blockerReason: "ಕಾರಣ",
  chooseReason: "ಕಾರಣ ಆಯ್ಕೆಮಾಡಿ",
  blockerEquipment: "ಯಂತ್ರ ಅಥವಾ ಉಪಕರಣದ ಸಮಸ್ಯೆ",
  blockerMaterials: "ಸಾಮಗ್ರಿಗಳ ಕೊರತೆ",
  blockerPersonal: "ಆರೋಗ್ಯ ಅಥವಾ ವೈಯಕ್ತಿಕ ತುರ್ತು ಪರಿಸ್ಥಿತಿ",
  blockerQuality: "ಗುಣಮಟ್ಟದ ಸಮಸ್ಯೆ",
  blockerPower: "ವಿದ್ಯುತ್ ಅಥವಾ ಮೂಲಸೌಕರ್ಯ ಸಮಸ್ಯೆ",
  blockerOther: "ಇತರೆ",
  blockerDetails: "ಹೆಚ್ಚುವರಿ ವಿವರಗಳು",
  intentFinished: "ಪೂರ್ಣಗೊಂಡ ಕೆಲಸ",
  cafeStep3: "3. ಸದಸ್ಯರು ಹೇಳಿದ ವಿವರಗಳು",
  cafeConsentLabel: "ಸದಸ್ಯರು ಖುದ್ದಾಗಿ ಹಾಜರಿದ್ದಾರೆ ಮತ್ತು ತಮ್ಮ ಪರವಾಗಿ ಇದನ್ನು ದಾಖಲಿಸಲು ಸ್ಪಷ್ಟ ಒಪ್ಪಿಗೆ ನೀಡಿದ್ದಾರೆ.",
  submitting: "ಸಲ್ಲಿಸಲಾಗುತ್ತಿದೆ…",
  submitConsentedEntry: "ಒಪ್ಪಿಗೆಯ ಪ್ರವೇಶ ಸಲ್ಲಿಸಿ",

  languageLabel: "ಭಾಷೆ",

  loadingImpactMetrics: "ಪರಿಣಾಮದ ಅಂಕಿಅಂಶಗಳನ್ನು ಲೋಡ್ ಮಾಡಲಾಗುತ್ತಿದೆ...",
  loadingNotices: "ಸೂಚನೆಗಳನ್ನು ಲೋಡ್ ಮಾಡಲಾಗುತ್ತಿದೆ…",
  loadingConversation: "ಸಂಭಾಷಣೆಯನ್ನು ಲೋಡ್ ಮಾಡಲಾಗುತ್ತಿದೆ…",
  loadingEllipsis: "ಲೋಡ್ ಆಗುತ್ತಿದೆ…",
  earlierMessages: "ಹಿಂದಿನ ಸಂದೇಶಗಳು",
  backToConversations: "ಸಂಭಾಷಣೆಗಳಿಗೆ ಹಿಂತಿರುಗಿ",
  conversationDetails: "ಸಂಭಾಷಣೆ ವಿವರಗಳು",
  participantsAndOrders: "ಭಾಗವಹಿಸುವವರು ಮತ್ತು ಸಂಬಂಧಿತ ಆರ್ಡರ್‌ಗಳು",
  participants: "ಭಾಗವಹಿಸುವವರು",
  chooseAnOrder: "ಆರ್ಡರ್ ಆಯ್ಕೆಮಾಡಿ",
  groupOrder: "ಗುಂಪಿನ ಆರ್ಡರ್",
  orderFallback: "ಆರ್ಡರ್",
  linking: "ಲಿಂಕ್ ಮಾಡಲಾಗುತ್ತಿದೆ…",
  linkOrder: "ಆರ್ಡರ್ ಲಿಂಕ್ ಮಾಡಿ",
  manualEntries: "ಕೈಯಾರೆ ನಮೂದುಗಳು",
  conversationTopics: "ಸಂಭಾಷಣೆ ವಿಷಯಗಳು",
  unreadLabel: "{count} ಓದದಿರುವವು",
  writeAnnouncementPlaceholder: "ಪ್ರಕಟಣೆ ಕರಡು ಬರೆಯಿರಿ…",
  draftReplyPlaceholder: "ಉತ್ತರ ಕರಡು ಬರೆಯಿರಿ…",
  draftCopied: "ಕರಡು ನಕಲಿಸಲಾಗಿದೆ.",
  selectDraftToCopy: "ನಕಲಿಸಲು ಕರಡು ಪಠ್ಯವನ್ನು ಆಯ್ಕೆಮಾಡಿ.",
  privateDraftNotice: "ಈ ಟ್ಯಾಬ್‌ನಲ್ಲಿ ಖಾಸಗಿ ಕರಡು · ಯಾವುದೇ ಸಂದೇಶ ಕಳುಹಿಸಿಲ್ಲ",
  copyDraft: "ಕರಡು ನಕಲಿಸಿ",
  draftAvailableTab: "ನೀವು ಈ ಪುಟವನ್ನು ಬಿಡುವವರೆಗೆ ಕರಡು ಲಭ್ಯವಿರುತ್ತದೆ.",
  onboardBuyerDesc: "ಈ ಸಂದೇಶವನ್ನು ಕ್ವಾರಂಟೈನ್‌ನಿಂದ ಬಿಡುಗಡೆ ಮಾಡಲು ಕಳುಹಿಸಿದವರ ವಿವರಗಳನ್ನು ದೃಢೀಕರಿಸಿ.",
  buyerName: "ಖರೀದಿದಾರರ ಹೆಸರು",
  phoneNumber: "ಫೋನ್ ಸಂಖ್ಯೆ",
  confirmBuyer: "ಖರೀದಿದಾರರನ್ನು ದೃಢೀಕರಿಸಿ",
  couldNotOnboardBuyer: "ಖರೀದಿದಾರರನ್ನು ಸೇರಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.",
  buyerOnboarded: "ಖರೀದಿದಾರರನ್ನು ಸೇರಿಸಲಾಗಿದೆ.",
  toteSeamSample: "ಟೋಟ್ ಹೊಲಿಗೆ ಮಾದರಿ",
  toteSeamDesc: "ಡೆಮೊ ಕಾರ್ಯಾಗಾರ ಸಂಭಾಷಣೆಯ ಫೋಟೋ.",
  enlargePhoto: "ಟೋಟ್ ಹೊಲಿಗೆ ಫೋಟೋವನ್ನು ದೊಡ್ಡದಾಗಿಸಿ",
  notOnQcRotationNotice:
    "ಆಯ್ಕೆಯಾದ ಪರಿಶೀಲಕರು ಮಾತ್ರ ಗುಣಮಟ್ಟದ ನಿರ್ಧಾರ ದಾಖಲಿಸಬಹುದು.",
  onRotation: "ಸರದಿಯಲ್ಲಿ",
  buyerOfferMeetsMvp:
    "ಖರೀದಿದಾರರ ದರ ({offer}/ಘಟಕ) ಕನಿಷ್ಠ ಬೆಲೆಗಿಂತ ({mvp}/ಘಟಕ) ಸಮ ಅಥವಾ ಹೆಚ್ಚಾಗಿದೆ. ಬೆಲೆ ಅನುಮೋದಿಸಲು ಸಿದ್ಧವಾಗಿದೆ.",
  offeredWord: "ಪ್ರಸ್ತಾವಿತ",
  insufficientPricingData:
    "ಈ ಉತ್ಪನ್ನಕ್ಕೆ ವಿಶ್ವಾಸಾರ್ಹ ವೆಚ್ಚದ ಆಧಾರವನ್ನು ಇನ್ನೂ ಲೆಕ್ಕಹಾಕಲು ಸಾಧ್ಯವಿಲ್ಲ; ಪ್ರತಿ-ಪ್ರಸ್ತಾವನೆ ಬರೆಯುವ ಮೊದಲು ಕ್ಯಾಟಲಾಗ್ ಬೆಲೆ ಸೇರಿಸಿ.",
  comparingQuotes: "ಪೂರೈಕೆದಾರರ ದರಗಳನ್ನು ಹೋಲಿಸಲಾಗುತ್ತಿದೆ...",
  noSupplierQuotes: "ಈ ಸಾಮಗ್ರಿಗೆ ಯಾವುದೇ ಪೂರೈಕೆದಾರರ ದರಗಳು ಲಭ್ಯವಿಲ್ಲ.",
  compareMaterialCosts: "ಸಾಮಗ್ರಿ ವೆಚ್ಚ ಮತ್ತು ವಿತರಣಾ ಸಮಯವನ್ನು ಹೋಲಿಸಿ.",
  colSupplier: "ಪೂರೈಕೆದಾರರು",
  colUnitPrice: "ಘಟಕ ಬೆಲೆ",
  colTotalCost: "ಒಟ್ಟು ವೆಚ್ಚ",
  colDelivery: "ವಿತರಣೆ",
  daysCount: "{count} ದಿನಗಳು",
  reviewCounterOfferWording: "ಪದಗಳನ್ನು ಪರಿಶೀಲಿಸಿ, ನಂತರ ಖರೀದಿದಾರರಿಗಾಗಿ ಪ್ರತಿ-ಪ್ರಸ್ತಾವನೆಯನ್ನು ನಕಲಿಸಿ.",
  counterOfferCopied: "ಪ್ರತಿ-ಪ್ರಸ್ತಾವನೆ ನಕಲಿಸಲಾಗಿದೆ.",
  counterOfferSentWaiting: "ಪ್ರತಿ-ಪ್ರಸ್ತಾವನೆ ಕಳುಹಿಸಲಾಗಿದೆ. ಖರೀದಿದಾರರ ಪರಿಷ್ಕೃತ ದರಕ್ಕಾಗಿ ಕಾಯಲಾಗುತ್ತಿದೆ.",
  counterOfferSentToast: "ಖರೀದಿದಾರರಿಗೆ ಪ್ರತಿ-ಪ್ರಸ್ತಾವನೆ ಕಳುಹಿಸಲಾಗಿದೆ.",
  perMemberConsentSummary:
    "ಸದಸ್ಯರ ಒಪ್ಪಿಗೆ: {consented} / {required} ಕೊಡುಗೆ ನೀಡುವ ಸದಸ್ಯರು ಒಪ್ಪಿದ್ದಾರೆ · {guarantee}",
  sharedWithBankNotice: "{target} ಜೊತೆಗೆ ಹಂಚಿಕೊಳ್ಳಲಾಗಿದೆ ({count} ಸದಸ್ಯರ ಒಪ್ಪಿಗೆಗಳು ಪರಿಶೀಲಿತ).",
  cannotComputeCostBasis: "ಈ ಉತ್ಪನ್ನಕ್ಕೆ ವಿಶ್ವಾಸಾರ್ಹ ವೆಚ್ಚ ಲೆಕ್ಕಹಾಕಲು ಸಾಧ್ಯವಿಲ್ಲ ({note}).",
  missingCatalogueData: "ಕ್ಯಾಟಲಾಗ್ ಡೇಟಾ ಕಾಣೆಯಾಗಿದೆ",
  mvpLine: "ಕನಿಷ್ಠ ಬೆಲೆ: ₹{mvp}/ಘಟಕ ({rec})",
  materialLabel: "ಸಾಮಗ್ರಿ",
  labourLabel: "ಶ್ರಮ",
  overheadLabel: "ಮೇಲ್ವೆಚ್ಚ",
  marginLabel: "ಲಾಭಾಂಶ",
  orderTasksFallback: "ಆರ್ಡರ್ ಕಾರ್ಯಗಳು",
  suggestedLabel: "ಸೂಚಿಸಲಾಗಿದೆ",
  noRequirement: "{item} ಇಲ್ಲ",
  adjustmentNotePlaceholder: "ಈ ಬದಲಾವಣೆಗೆ ಐಚ್ಛಿಕ ಟಿಪ್ಪಣಿ",
  approveOption: "ಆಯ್ಕೆ {letter} ಅನುಮೋದಿಸಿ: {summary}",
  recoveryOptionApproved: "ಪರಿಹಾರ ಆಯ್ಕೆ {letter} ಅನುಮೋದಿಸಲಾಗಿದೆ.",
  qualityDecisionRecorded: "ಗುಣಮಟ್ಟ ನಿರ್ಧಾರ ದಾಖಲಾಗಿದೆ.",
  simulatedOrderToast: "ಖರೀದಿದಾರರ ಆರ್ಡರ್ ಸ್ವೀಕರಿಸಲಾಗಿದೆ.",
  unverifiedContact: "ಪರಿಶೀಲಿಸದ ಸಂಪರ್ಕ",
  groupConversation: "ಗುಂಪು ಸಂಭಾಷಣೆ",
  membersCount: "{count} ಸದಸ್ಯರು",
  demoTag: "ಡೆಮೊ",
  conversationTag: "ಸಂಭಾಷಣೆ",
  channelWhatsapp: "ವಾಟ್ಸಾಪ್",
  channelVoice: "ಧ್ವನಿ ಕರೆಗಳು",
  channelCafe: "ಜನಎಐ ಕೆಫೆ",
  channelManual: "ಕೈಯಾರೆ ನಮೂದು",
  fieldProduct: "ಉತ್ಪನ್ನ",
  fieldQuantity: "ಪ್ರಮಾಣ",
  fieldOfferedPrice: "ಪ್ರಸ್ತಾವಿತ ಬೆಲೆ",
  fieldDueDate: "ಅಂತಿಮ ದಿನಾಂಕ",
  stepCut: "ಕತ್ತರಿಸುವುದು",
  stepStitch: "ಹೊಲಿಗೆ",
  stepCheckAndPack: "ಪರಿಶೀಲನೆ ಮತ್ತು ಪ್ಯಾಕಿಂಗ್",
  memberBalanceSpeech: "{name}, ನಿಮ್ಮ ಪರಿಶೀಲಿತ ಬಾಕಿ {amount} ರೂಪಾಯಿಗಳು.",
  cafeExamplePlaceholder: "ಉದಾ., 15 ಹತ್ತಿ ಟೋಟ್ ಬ್ಯಾಗ್ ಪೂರ್ಣಗೊಂಡಿದೆ",
  recordedTrace: "ದಾಖಲಾಗಿದೆ ({status}) • ಟ್ರೇಸ್ {traceId}",
  unitsShort: "ಘ",
  minutesShort: "ನಿ",
  minutesPerDayShort: "ನಿಮಿಷ/ದಿನ",
  stepCounterOfferHint: "ಖರೀದಿದಾರರಿಂದ ಬಂದ ಪರಿಷ್ಕೃತ ದರವನ್ನು ದಾಖಲಿಸಿ.",
  stepNegotiatingHint: "ಇತ್ತೀಚಿನ ದರವನ್ನು ಪರಿಶೀಲಿಸಿ ಅಥವಾ ಒಪ್ಪಿದ ಬೆಲೆಯನ್ನು ಅನುಮೋದಿಸಿ.",
  goToQc: "QC ಗೆ ಹೋಗಿ",
  allocationProgressUnits: "{allocated} / {total} ಘಟಕಗಳು",
  unitsLeftShort: "({count} ಬಾಕಿ)",
  unitsOverShort: "({count} ಹೆಚ್ಚು)",
  colStep: "ಹಂತ",
  colAssigned: "ನಿಯೋಜಿತ",
  colPassed: "ತೇರ್ಗಡೆ",
  colTime: "ಅಂದಾಜು ಸಮಯ",
  solverAlternativesLabel: "ಪರ್ಯಾಯಗಳು",
  collapseSidebar: "ನ್ಯಾವಿಗೇಷನ್ ಕುಗ್ಗಿಸಿ",
  expandSidebar: "ನ್ಯಾವಿಗೇಷನ್ ವಿಸ್ತರಿಸಿ",
  openNavigation: "ನ್ಯಾವಿಗೇಷನ್ ತೆರೆಯಿರಿ",
  qcPassedProgress: "{passed} / {assigned} ತೇರ್ಗಡೆ",
  unitsToPassLabel: "ತೇರ್ಗಡೆಯಾದ ಘಟಕಗಳು",
  recordPass: "ತೇರ್ಗಡೆ ದಾಖಲಿಸಿ",
  allUnitsPassed: "ಎಲ್ಲವೂ ತೇರ್ಗಡೆ",
  unitsFlaggedLabel: "ಗುರುತಿಸಿದ ಘಟಕಗಳು",
  flagReasonPlaceholder: "ಗುರುತಿಸಲು ಕಾರಣ (ಉದಾ., ಅಸಮ ಹೊಲಿಗೆ ಅಂಚು)",
  confirmFlag: "ಗುರುತಿಸುವಿಕೆ ದೃಢೀಕರಿಸಿ",
  flaggedSummary: "{count} ಘಟಕ(ಗಳನ್ನು) ಗುರುತಿಸಲಾಗಿದೆ: {reason}",
  couldNotLoadWorkspace: "ಕಾರ್ಯಕ್ಷೇತ್ರವನ್ನು ಲೋಡ್ ಮಾಡಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.",
  actionFailed: "ಕ್ರಿಯೆ ವಿಫಲವಾಗಿದೆ.",
  couldNotUpdateOrder: "ಆರ್ಡರ್ ನವೀಕರಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.",
  failedSubmit: "ಸಲ್ಲಿಸಲು ವಿಫಲವಾಗಿದೆ",
  failedCreateDraft: "ಕರಡು ಆರ್ಡರ್ ರಚಿಸಲು ವಿಫಲವಾಗಿದೆ",
  failedRecordQc: "QC ದಾಖಲಿಸಲು ವಿಫಲವಾಗಿದೆ",
  failedLoadQuotes: "ಪೂರೈಕೆದಾರರ ದರಗಳನ್ನು ಲೋಡ್ ಮಾಡಲು ವಿಫಲವಾಗಿದೆ",
  failedDraftCounterOffer: "ಪ್ರತಿ-ಪ್ರಸ್ತಾವನೆ ಕರಡು ರಚಿಸಲು ವಿಫಲವಾಗಿದೆ",
  failedSendCounterOffer: "ಪ್ರತಿ-ಪ್ರಸ್ತಾವನೆ ಕಳುಹಿಸಲು ವಿಫಲವಾಗಿದೆ",
  failedLoadBankSummary: "ಬ್ಯಾಂಕ್ ಸಾರಾಂಶ ಲೋಡ್ ಮಾಡಲು ವಿಫಲವಾಗಿದೆ",
  failedShareBankSummary: "ಬ್ಯಾಂಕ್ ಸಾರಾಂಶ ಹಂಚಿಕೊಳ್ಳಲು ವಿಫಲವಾಗಿದೆ",
  assignMemberAria: "{step} ಗಾಗಿ ಸದಸ್ಯರನ್ನು ನಿಯೋಜಿಸಿ ({member})",
  decreaseUnitsAria: "{member} ಗಾಗಿ ಘಟಕಗಳನ್ನು ಕಡಿಮೆ ಮಾಡಿ",
  increaseUnitsAria: "{member} ಗಾಗಿ ಘಟಕಗಳನ್ನು ಹೆಚ್ಚಿಸಿ",
  unitsForAria: "{member} ಗಾಗಿ ಘಟಕಗಳು",
  newMemberForAria: "{step} ಗಾಗಿ ಹೊಸ ಸದಸ್ಯರು",
  sentCounterOfferLabel: "ಕಳುಹಿಸಿದ ಪ್ರತಿ-ಪ್ರಸ್ತಾವನೆ",
  flagReasonRequired: "ದಯವಿಟ್ಟು ಗುರುತಿಸಲು ಕಾರಣವನ್ನು ನಮೂದಿಸಿ.",
  declineOrder: "ಆರ್ಡರ್ ನಿರಾಕರಿಸಿ",
  declineOrderTitle: "ಈ ಆರ್ಡರ್ ಅನ್ನು ನಿರಾಕರಿಸುವುದೇ?",
  declineOrderDesc: "ಆರ್ಡರ್ ಅನ್ನು ನಿರಾಕರಿಸಲಾಗಿದೆ ಎಂದು ಗುರುತಿಸಲಾಗುತ್ತದೆ ಮತ್ತು ಉತ್ಪಾದನೆಗೆ ಹೋಗುವುದಿಲ್ಲ.",
  confirmDecline: "ಆರ್ಡರ್ ನಿರಾಕರಿಸಿ",
  acceptOrder: "ಆರ್ಡರ್ ಸ್ವೀಕರಿಸಿ",
  stepAcceptOrderHint: "ಬೆಲೆ ನಿಗದಿಯಾಗಿದೆ. ಕೆಲಸದ ಯೋಜನೆಗೆ ಮುಂದುವರಿಯಲು ಆರ್ಡರ್ ಸ್ವೀಕರಿಸಿ.",
};

const hi: Record<TranslationKey, string> = {
  accountProfile: "प्रोफ़ाइल",
  basicInformation: "मूल जानकारी",
  personalDetails: "व्यक्तिगत विवरण",
  editDetails: "विवरण संपादित करें",
  saveDetails: "बदलाव सहेजें",
  detailsSaved: "बदलाव सहेजे गए",
  authLogin: "साइन इन करें",
  authSignup: "समूह बनाएँ",
  authLogout: "साइन आउट करें",
  authIdentifier: "यूज़रनेम या ईमेल",
  authUsername: "यूज़रनेम",
  authEmail: "ईमेल",
  authPassword: "पासवर्ड",
  authName: "समूह प्रमुख का नाम",
  authGroup: "समूह का नाम",
  authVillage: "गाँव",
  authPhone: "प्रमुख का फ़ोन नंबर",
  authWait: "लोड हो रहा है…",
  authRetry: "फिर से कोशिश करें",
  authCredentials: "यूज़रनेम या ईमेल और पासवर्ड जाँचें।",
  authDuplicate: "ये खाता विवरण पहले से पंजीकृत हैं।",
  tagline: "महिलाएं · कार्य · उद्यम",
  skipToContent: "मुख्य सामग्री पर जाएं",
  workspace: "कार्यक्षेत्र",
  assistedServices: "सहायता सेवाएं",
  leaderDesk: "नेता डेस्क",
  groupWorkspace: "समूह कार्यक्षेत्र",
  groupLeader: "समूह नेता",
  searchWorkspace: "कार्यक्षेत्र खोजें…",
  searchPagesPlaceholder: "पृष्ठ, ऑर्डर, उत्पाद या सदस्य खोजें…",
  noResultsFor: "“{query}” के लिए कोई परिणाम नहीं।",
  memberRecord: "सदस्य रिकॉर्ड",
  retryConnection: "पुनः कनेक्ट करें",
  retry: "पुनः प्रयास करें",
  cancel: "रद्द करें",
  loadingWorkspace: "आपके समूह का कार्यक्षेत्र लोड हो रहा है…",
  connectLedger: "अपना कार्यक्षेत्र देखने के लिए समूह बहीखाते से जुड़ें।",

  navDashboard: "डैशबोर्ड",
  navOrders: "ऑर्डर",
  navProduction: "उत्पादन",
  navMembers: "सदस्य",
  navCommunications: "संचार",
  navPayouts: "भुगतान",
  navInsights: "विश्लेषण",
  navCafe: "जनएआई कैफ़े",

  namaste: "नमस्ते",
  overviewSubtitle: "आपके समूह का काम कैसा चल रहा है, यहाँ देखें।",
  totalOrders: "कुल ऑर्डर",
  awaitingDraftReview: "{count} ड्राफ्ट समीक्षा की प्रतीक्षा में",
  groupMembers: "समूह सदस्य",
  currentlyInProduction: "वर्तमान में {count} उत्पादन में",
  qcPassed: "गुणवत्ता पास",
  ofAssignedUnits: "आवंटित {count} इकाइयों में से",
  pendingPayouts: "बकाया भुगतान",
  pendingPayoutBatches: "{count} बकाया भुगतान बैच",
  deliveryOutlook: "डिलीवरी अनुमान",
  next4Weeks: "अगले 4 सप्ताह",
  next8Weeks: "अगले 8 सप्ताह",
  unitsDuePeriod: "इस अवधि में देय इकाइयां",
  unitsDueTooltip: "इस तिथि तक देय इकाइयां",
  quickActions: "त्वरित कार्य",
  createOrder: "ऑर्डर बनाएं",
  createOrderDesc: "समीक्षा के लिए ड्राफ्ट बनाने हेतु खरीदार का अनुरोध दर्ज करें।",
  enterNewDraft: "नया ड्राफ्ट दर्ज करें",
  trackProduction: "उत्पादन ट्रैक करें",
  reviewAssignedWork: "आवंटित कार्य देखें",
  openInbox: "इनबॉक्स खोलें",
  reviewGroupMessages: "समूह संदेश देखें",
  viewMembers: "सदस्य देखें",
  findMemberRecord: "सदस्य रिकॉर्ड खोजें",
  recentOrders: "हाल के ऑर्डर",
  viewAllOrders: "सभी ऑर्डर देखें",
  noOrdersYet: "अभी तक कोई ऑर्डर नहीं",
  createFirstOrder: "अपना पहला ऑर्डर बनाएं",

  ordersSubtitle: "प्राप्ति से लेकर गुणवत्ता जांच तक ग्राहक ऑर्डर ट्रैक करें।",
  acrossYourGroup: "आपके पूरे समूह में",
  draftReviewMetric: "ड्राफ्ट समीक्षा",
  awaitingConfirmation: "पुष्टि की प्रतीक्षा",
  inProductionMetric: "उत्पादन में",
  workAllocated: "कार्य आवंटित",
  qualityReviewMetric: "गुणवत्ता समीक्षा",
  awaitingQcClearance: "QC मंजूरी की प्रतीक्षा",
  orderRegister: "ऑर्डर रजिस्टर",
  simulateBuyerOrder: "खरीदार ऑर्डर सिमुलेट करें",
  searchOrdersPlaceholder: "ऑर्डर खोजें…",
  mostRecent: "सबसे हाल का",
  dueDate: "नियत तिथि",
  handoffApproved: "काम फिर से बाँट दिया गया।",
  extensionRequested: "तारीख बदलने का अनुरोध किया गया।",
  awaitingBuyer: "{date} की डिलीवरी के लिए खरीदार की मंज़ूरी बाकी है।",
  transferTo: "काम किसे सौंपें",
  chooseReplacement: "योग्य सदस्य चुनें",
  capacityUnits: "{count} इकाइयों तक की क्षमता",
  transferUnits: "सौंपी जाने वाली इकाइयाँ",
  stillBlocked: "बदलाव के बाद बाधित इकाइयाँ · {count}",
  approveTransfer: "काम का बदलाव मंज़ूर करें",
  noReplacement: "ज़रूरी कौशल, उपकरण और समय वाला कोई सदस्य उपलब्ध नहीं है।",
  extensionDeclined: "खरीदार ने अनुरोध अस्वीकार किया। तारीख वही है।",
  requestExtension: "खरीदार से डिलीवरी {date} तक बढ़ाने का अनुरोध करें",
  extensionUnavailable: "तारीख बढ़ाने के लिए खरीदार और नियत तारीख ज़रूरी हैं। कोई अन्य अनुरोध लंबित नहीं होना चाहिए।",
  refreshRecovery: "समाधान विकल्प फिर से देखें",
  filterAllOrders: "सभी ऑर्डर",
  filterDraft: "ड्राफ्ट",
  filterPlanning: "योजना",
  filterProduction: "उत्पादन",
  filterQuality: "गुणवत्ता",
  noMatchingOrders: "कोई मेल खाने वाला ऑर्डर नहीं",
  tryDifferentFilter: "कोई दूसरा फ़िल्टर आज़माएं या नया ऑर्डर बनाएं।",
  colOrder: "ऑर्डर",
  colQuantity: "मात्रा",
  colDueDate: "नियत तिथि",
  colStatus: "स्थिति",
  productionOrder: "उत्पादन ऑर्डर",
  unitsCount: "{count} इकाइयां",
  unscheduled: "अनिर्धारित",
  pending: "लंबित",

  statusDRAFT: "ड्राफ्ट समीक्षा",
  statusCONFIRMED: "पुष्ट",
  statusCOUNTER_OFFER_SENT: "जवाबी प्रस्ताव भेजा गया",
  statusNEGOTIATING: "बातचीत जारी",
  statusPRICING_APPROVED: "मूल्य स्वीकृत",
  statusALLOCATION_PROPOSED: "योजना प्रस्तावित",
  statusALLOCATION_APPROVED: "योजना स्वीकृत",
  statusIN_PRODUCTION: "उत्पादन में",
  statusQC_PENDING: "गुणवत्ता समीक्षा",
  statusQC_CLEARED: "QC पूर्ण",
  statusPAYOUT_PENDING: "समूह समीक्षा",
  statusPAYOUT_APPROVED: "आपत्ति अवधि",
  statusDISPUTED: "विवादित",
  statusDECLINED: "अस्वीकृत",
  statusDISBURSED: "भुगतान किया गया",

  orderDetails: "ऑर्डर विवरण",
  offerPerUnit: "प्रति इकाई प्रस्ताव",
  stageDraft: "ड्राफ्ट",
  stagePlanning: "योजना",
  stageProduction: "उत्पादन",
  stageQuality: "गुणवत्ता",
  loadingOrderDetails: "ऑर्डर विवरण लोड हो रहा है…",
  sourceMessage: "मूल संदेश",
  agreedUnitPriceLabel: "स्वीकृत इकाई मूल्य (₹)",
  nextStep: "अगला कदम",
  stepDraftHint: "आगे बढ़ने के लिए निकाले गए ऑर्डर विवरण की पुष्टि करें।",
  stepConfirmedHint: "लागत विवरण की समीक्षा करें और इकाई मूल्य स्वीकृत करें।",
  stepPricingHint: "इस ऑर्डर के लिए कार्य आवंटन तैयार करें।",
  stepAllocProposedHint: "CP-SAT कार्य आवंटन स्वीकृत करें।",
  stepAllocApprovedHint: "आवंटन सक्रिय है। नीचे QC दर्ज करें।",
  stepQcClearedHint: "सभी आइटम QC में पास हो गए हैं। भुगतान बैच शुरू करें।",
  initiatePayout: "भुगतान शुरू करें",
  payoutInitiatedToast: "भुगतान बैच शुरू हो गया",
  confirmOrder: "ऑर्डर की पुष्टि करें",
  checkMinPrice: "न्यूनतम मूल्य जांचें",
  approvePrice: "मूल्य स्वीकृत करें",
  approvePriceTitle: "इकाई मूल्य स्वीकृत करें?",
  confirmPrice: "मूल्य पुष्टि करें",
  buyerRevisedOfferLabel: "खरीदार का संशोधित प्रस्ताव (₹/इकाई)",
  recordBuyerRevisedOffer: "संशोधित प्रस्ताव दर्ज करें",
  generateWorkPlan: "कार्य योजना बनाएं",
  approveAllocation: "आवंटन स्वीकृत करें",
  confidencePct: "{pct}% विश्वास",
  spanLabel: "अंश",
  missing: "अनुपलब्ध",
  none: "कोई नहीं",
  workAllocation: "कार्य आवंटन",
  leaderControls: "नेता नियंत्रण",
  addMember: "+ सदस्य जोड़ें",
  whySuggested: "क्यों सुझाया गया",
  hideReason: "कारण छिपाएं",
  remove: "हटाएं",
  openBlockersRecovery: "खुली बाधाएं — समाधान विकल्प",
  unitsRemaining: "{count} इकाइयां शेष",

  groupProtection: "समूह सुरक्षा",
  underpricingCaught: "कम मूल्य पकड़ा गया",
  recoveryActionsResolved: "सुलझाई गई बाधाएं",
  buyer: "खरीदार",
  product: "उत्पाद",
  quantityUnits: "मात्रा (इकाइयां)",
  offerPerUnitRs: "प्रति इकाई प्रस्ताव (₹)",
  dueInDays: "शेष दिन",
  creating: "बनाया जा रहा है…",
  createDraftOrder: "ड्राफ्ट ऑर्डर बनाएं",
  addBuyer: "नया खरीदार जोड़ें",
  saveBuyer: "खरीदार सहेजें",
  memberProduction: "सदस्य उत्पादन",
  loadingMemberStatuses: "सदस्य स्थिति लोड हो रही है...",
  noActiveMembers: "कोई सक्रिय सदस्य नहीं मिला।",
  colMember: "सदस्य",
  colPassedAssigned: "पास / आवंटित",
  colWorkloadPref: "कार्य प्राथमिकता",
  liveNOT_STARTED: "शुरू नहीं",
  liveIN_PROGRESS: "प्रगति पर",
  liveBLOCKED: "बाधित",
  liveSUBMITTED: "प्रस्तुत",
  qualityChecks: "गुणवत्ता जांच",
  rubricLabel: "मानदंड",
  rotatingQcReviewer: "चक्रिय QC समीक्षक:",
  agreedReferenceRubric: "स्वीकृत संदर्भ मानदंड",
  flagEscalateNote: "त्रुटि / एस्केलेशन नोट",
  pass: "पास",
  flag: "फ्लैग करें",
  noActiveAssignmentsQc: "निरीक्षण के लिए अभी कोई सक्रिय कार्य नहीं है।",
  supplierQuotesTitle: "आपूर्तिकर्ता कोट्स और जवाबी प्रस्ताव",
  compareSuppliers: "आपूर्तिकर्ताओं की तुलना करें",
  draftCounterOffer: "जवाबी प्रस्ताव लिखें",
  draftCustomQuote: "फिर भी कस्टम कोट लिखें",
  copyCounterOffer: "जवाबी प्रस्ताव कॉपी करें",
  sendCounterOfferBuyer: "खरीदार को जवाबी प्रस्ताव भेजें",
  sending: "भेजा जा रहा है...",
  bankSummaryTitle: "बैंक-तैयार साख सारांश",
  previewSummary: "सारांश देखें",
  recordConsentShare: "सदस्य सहमति दर्ज करें और साझा करें",
  sharing: "साझा हो रहा है...",
  completedTotalOrders: "पूर्ण / कुल ऑर्डर",
  groupQualityScore: "समूह गुणवत्ता स्कोर",
  groupDisbursed: "समूह को वितरित",
  bankSummaryHint: "बैंक के साथ साझा करने से पहले समूह का इतिहास देखें और सदस्य सहमति दर्ज करें।",

  productionSubtitle: "आवंटित कार्य, गुणवत्ता जांच और खुली बाधाओं को ट्रैक करें।",
  openBlockers: "खुली बाधाएं",
  noOpenBlockers: "कोई खुली उत्पादन बाधा नहीं।",

  registerMember: "सदस्य जोड़ें",
  memberRegistered: "सदस्य जोड़ा गया।",
  totalMembers: "कुल सदस्य",
  skilledMembers: "कुशल सदस्य",
  allMembers: "सभी सदस्य",
  memberSkills: "कौशल",
  recentJoins: "हाल में जुड़े",
  pastMonth: "पिछले 30 दिनों में पंजीकृत",
  searchMembers: "नाम या कौशल से खोजें",
  allSkills: "सभी कौशल",
  allWorkStatuses: "सभी स्थितियाँ",
  noMemberMatches: "कोई मेल खाता सदस्य नहीं",
  clearFilters: "फ़िल्टर हटाएँ",
  noMemberSkills: "कोई कौशल दर्ज नहीं है",
  memberTools: "उपकरण",
  memberAvailability: "दैनिक उपलब्धता",
  minutesPerDay: "{count} मिनट प्रतिदिन",
  availabilityMinutes: "प्रतिदिन उपलब्ध मिनट",
  memberRole: "भूमिका",
  registeredOn: "पंजीकरण तिथि",
  contactChannel: "संपर्क माध्यम",
  openMemberThread: "बातचीत खोलें",
  emptyThread: "अभी कोई संदेश नहीं है",
  noMemberThread: "अभी कोई बातचीत नहीं है",
  recentAssignments: "हाल का काम",
  noAssignments: "अभी कोई काम नहीं सौंपा गया है",
  backToMembers: "सदस्य सूची पर लौटें",
  memberFullName: "पूरा नाम",
  capabilityHint: "प्रविष्टियों को अल्पविराम से अलग करें",
  memberPhoneConflict: "यह फ़ोन नंबर पहले से पंजीकृत है।",
  invalidMemberPhone: "भारत का 10 अंकों वाला नंबर या देश कोड सहित नंबर दर्ज करें।",
  workProposed: "प्रस्तावित",
  workApproved: "स्वीकृत",
  workCompleted: "पूरा हुआ",
  workReassigned: "फिर से सौंपा गया",
  workOverridden: "बदला गया",
  membersSubtitle: "व्यक्तिगत कार्य रिकॉर्ड, कमाई और सूचनाएं देखें।",
  memberRecordSubtitle: "हर सदस्य अपना कार्य और भुगतान रिकॉर्ड कभी भी देख या सुन सकती है।",
  disbursedBalance: "भुगतान की गई शेष राशि",
  hearBalance: "शेष राशि सुनें",
  replayableNoticesTitle: "पुनः सुनने योग्य सूचनाएं और कमाई विवरण",
  noNoticesYet: "अभी तक कोई सूचना दर्ज नहीं है।",
  groupDecision: "समूह निर्णय",
  yourIndividualRecord: "आपका व्यक्तिगत रिकॉर्ड",
  replay: "दोबारा सुनें",
  privateCoachingTitle: "निजी मार्गदर्शन नोट्स (केवल आपके लिए)",

  commsSubtitle: "व्हाट्सएप और वॉइस कॉल के माध्यम से सदस्यों के साथ समन्वय करें।",
  tabWhatsapp: "व्हाट्सएप",
  tabVoiceCalls: "वॉइस कॉल",
  assignedWork: "सौंपा गया काम",
  sandboxWhatsapp: "सैंडबॉक्स · सिम्युलेटेड WhatsApp संदेश",
  sandboxVoice: "सैंडबॉक्स · सिम्युलेटेड कॉल",
  playCallPreview: "सिम्युलेटेड कॉल सुनें",
  stopCallPreview: "रोकें",
  callPreviewError: "कॉल नहीं चल सकी। जाँचें कि ब्राउज़र बोलकर पढ़ सकता है और डिवाइस पर अंग्रेज़ी आवाज़ इंस्टॉल है।",
  cafePickupReady: "कैफ़े से लेने के लिए तैयार",
  tabAnnouncements: "घोषणाएं",
  tabMore: "अधिक",
  draftAnnouncement: "घोषणा ड्राफ्ट",
  draftAnnouncementDesc: "समूह अपडेट तैयार करें और साझा करने के लिए कॉपी करें।",
  groupAnnouncements: "समूह घोषणाएं",
  noGroupNoticesYet: "अभी तक कोई समूह सूचना नहीं",
  noGroupNoticesDesc: "आपके समूह की भुगतान समीक्षा और स्वीकृति सूचनाएं यहां दिखाई देंगी।",
  searchConversations: "बातचीत खोजें…",
  filterAll: "सभी",
  filterOrders: "ऑर्डर",
  filterTasks: "कार्य",
  filterGeneral: "सामान्य",
  noConversations: "कोई बातचीत नहीं",
  conversationHistory: "बातचीत का इतिहास",
  selectConversationPrompt: "संदेश और संबंधित ऑर्डर देखने के लिए कोई बातचीत चुनें।",
  today: "आज",
  yesterday: "कल",
  relatedOrders: "संबंधित ऑर्डर",
  reviewWorkPlan: "कार्य योजना देखें",
  linkAnOrder: "ऑर्डर जोड़ें",
  viewParticipants: "प्रतिभागी देखें",
  onboardBuyer: "खरीदार जोड़ें",
  needsReview: "समीक्षा आवश्यक",
  replyDraft: "उत्तर ड्राफ्ट",
  announcementDraft: "घोषणा ड्राफ्ट",

  payoutsSubtitle: "समूह भुगतान बैच और उनकी आपत्ति अवधि की समीक्षा करें।",
  payoutBatches: "भुगतान बैच",
  noPayoutBatchesYet: "अभी तक कोई भुगतान बैच नहीं",
  noPayoutBatchesDesc: "बैच शुरू होने पर समूह भुगतान यहां दिखाई देंगे।",
  evaluateContestWindow: "आपत्ति अवधि जांचें",
  evaluateWindowTitle: "आपत्ति अवधि की जांच करें?",
  evaluateWindowDesc:
    "यदि अवधि समाप्त हो गई है और कोई खुली आपत्ति नहीं है, तो बहीखाता इस स्वीकृत बैच का भुगतान कर सकता है।",
  evaluateWindowBtn: "अवधि जांचें",
  insightsSubtitle: "अपने समूह के संचालन के वित्तीय प्रभाव और लागत को ट्रैक करें।",
  operatingCost: "संचालन लागत",

  cafeSubtitle: "सदस्य की सहमति से उनका मौखिक अपडेट दर्ज करें।",
  assistedEntry: "सहायता प्रविष्टि",
  assistedEntryDesc: "बिना फोन वाले सदस्यों के लिए। हमेशा पहले सदस्य की सहमति लें।",
  cafeStep1: "1. सदस्य का फोन या आईडी",
  cafeStep2: "2. सदस्य क्या रिपोर्ट कर रही हैं?",
  intentNewOrder: "नया ऑर्डर",
  reportBlocker: "बाधा दर्ज करें",
  blockerReported: "बाधा दर्ज हो गई",
  blockerAssignment: "ऑर्डर और काम",
  chooseAssignment: "प्रभावित काम चुनें",
  blockerCompleted: "पूर्ण",
  blockerAffected: "प्रभावित इकाइयाँ",
  blockerReason: "कारण",
  chooseReason: "कारण चुनें",
  blockerEquipment: "मशीन या उपकरण की समस्या",
  blockerMaterials: "सामग्री की कमी",
  blockerPersonal: "स्वास्थ्य या निजी आपात स्थिति",
  blockerQuality: "गुणवत्ता की समस्या",
  blockerPower: "बिजली या बुनियादी सुविधा की समस्या",
  blockerOther: "अन्य",
  blockerDetails: "अतिरिक्त जानकारी",
  intentFinished: "पूरा हुआ काम",
  cafeStep3: "3. सदस्य द्वारा बताए गए विवरण",
  cafeConsentLabel: "सदस्य स्वयं उपस्थित हैं और उन्होंने अपनी ओर से इसे दर्ज करने की स्पष्ट सहमति दी है।",
  submitting: "जमा किया जा रहा है…",
  submitConsentedEntry: "सहमति के साथ प्रविष्टि जमा करें",

  languageLabel: "भाषा",

  loadingImpactMetrics: "प्रभाव आँकड़े लोड हो रहे हैं...",
  loadingNotices: "सूचनाएं लोड हो रही हैं…",
  loadingConversation: "बातचीत लोड हो रही है…",
  loadingEllipsis: "लोड हो रहा है…",
  earlierMessages: "पिछले संदेश",
  backToConversations: "बातचीत पर वापस जाएं",
  conversationDetails: "बातचीत विवरण",
  participantsAndOrders: "प्रतिभागी और संबंधित ऑर्डर",
  participants: "प्रतिभागी",
  chooseAnOrder: "एक ऑर्डर चुनें",
  groupOrder: "समूह ऑर्डर",
  orderFallback: "ऑर्डर",
  linking: "जोड़ा जा रहा है…",
  linkOrder: "ऑर्डर जोड़ें",
  manualEntries: "मैन्युअल प्रविष्टियाँ",
  conversationTopics: "बातचीत के विषय",
  unreadLabel: "{count} अपठित",
  writeAnnouncementPlaceholder: "घोषणा ड्राफ्ट लिखें…",
  draftReplyPlaceholder: "उत्तर ड्राफ्ट लिखें…",
  draftCopied: "ड्राफ्ट कॉपी हो गया।",
  selectDraftToCopy: "कॉपी करने के लिए ड्राफ्ट टेक्स्ट चुनें।",
  privateDraftNotice: "इस टैब में निजी ड्राफ्ट · कोई संदेश नहीं भेजा गया",
  copyDraft: "ड्राफ्ट कॉपी करें",
  draftAvailableTab: "जब तक आप यह पृष्ठ नहीं छोड़ते तब तक ड्राफ्ट उपलब्ध है।",
  onboardBuyerDesc: "इस संदेश को क्वारंटीन से हटाने के लिए भेजने वाले का विवरण पुष्टि करें।",
  buyerName: "खरीदार का नाम",
  phoneNumber: "फोन नंबर",
  confirmBuyer: "खरीदार की पुष्टि करें",
  couldNotOnboardBuyer: "खरीदार को जोड़ा नहीं जा सका।",
  buyerOnboarded: "खरीदार जुड़ गया।",
  toteSeamSample: "टोट सिलाई नमूना",
  toteSeamDesc: "डेमो कार्यशाला बातचीत की फोटो।",
  enlargePhoto: "टोट सिलाई फोटो बड़ा करें",
  notOnQcRotationNotice:
    "केवल चयनित समीक्षक गुणवत्ता निर्णय दर्ज कर सकते हैं।",
  onRotation: "चक्र में",
  buyerOfferMeetsMvp:
    "खरीदार का प्रस्ताव ({offer}/इकाई) न्यूनतम मूल्य ({mvp}/इकाई) के बराबर या अधिक है। मूल्य स्वीकृत करने के लिए तैयार।",
  offeredWord: "प्रस्तावित",
  insufficientPricingData:
    "इस उत्पाद के लिए विश्वसनीय लागत आधार की गणना अभी नहीं की जा सकती; जवाबी प्रस्ताव लिखने से पहले कैटलॉग मूल्य जोड़ें।",
  comparingQuotes: "आपूर्तिकर्ता कोट्स की तुलना हो रही है...",
  noSupplierQuotes: "इस सामग्री के लिए कोई आपूर्तिकर्ता कोट उपलब्ध नहीं है।",
  compareMaterialCosts: "सामग्री लागत और डिलीवरी समय की तुलना करें।",
  colSupplier: "आपूर्तिकर्ता",
  colUnitPrice: "इकाई मूल्य",
  colTotalCost: "कुल लागत",
  colDelivery: "डिलीवरी",
  daysCount: "{count} दिन",
  reviewCounterOfferWording: "शब्दों की समीक्षा करें, फिर खरीदार के लिए जवाबी प्रस्ताव कॉपी करें।",
  counterOfferCopied: "जवाबी प्रस्ताव कॉपी हो गया।",
  counterOfferSentWaiting: "जवाबी प्रस्ताव भेजा गया। खरीदार के संशोधित प्रस्ताव की प्रतीक्षा है।",
  counterOfferSentToast: "खरीदार को जवाबी प्रस्ताव भेजा गया।",
  perMemberConsentSummary:
    "प्रति-सदस्य सहमति: {consented} / {required} योगदानकर्ता सदस्यों ने सहमति दी · {guarantee}",
  sharedWithBankNotice: "{target} के साथ साझा किया गया ({count} प्रति-सदस्य सहमतियां सत्यापित)।",
  cannotComputeCostBasis: "इस उत्पाद के लिए विश्वसनीय लागत गणना संभव नहीं ({note})।",
  missingCatalogueData: "कैटलॉग डेटा अनुपलब्ध",
  mvpLine: "न्यूनतम मूल्य: ₹{mvp}/इकाई ({rec})",
  materialLabel: "सामग्री",
  labourLabel: "श्रम",
  overheadLabel: "ऊपरी व्यय",
  marginLabel: "मार्जिन",
  orderTasksFallback: "ऑर्डर कार्य",
  suggestedLabel: "सुझाया गया",
  noRequirement: "{item} नहीं",
  adjustmentNotePlaceholder: "इस बदलाव के लिए वैकल्पिक नोट",
  approveOption: "विकल्प {letter} स्वीकृत करें: {summary}",
  recoveryOptionApproved: "समाधान विकल्प {letter} स्वीकृत हुआ।",
  qualityDecisionRecorded: "गुणवत्ता निर्णय दर्ज हुआ।",
  simulatedOrderToast: "खरीदार का ऑर्डर प्राप्त हुआ।",
  unverifiedContact: "असत्यापित संपर्क",
  groupConversation: "समूह बातचीत",
  membersCount: "{count} सदस्य",
  demoTag: "डेमो",
  conversationTag: "बातचीत",
  channelWhatsapp: "व्हाट्सएप",
  channelVoice: "वॉइस कॉल",
  channelCafe: "जनएआई कैफ़े",
  channelManual: "मैन्युअल प्रविष्टि",
  fieldProduct: "उत्पाद",
  fieldQuantity: "मात्रा",
  fieldOfferedPrice: "प्रस्तावित मूल्य",
  fieldDueDate: "नियत तिथि",
  stepCut: "कटाई",
  stepStitch: "सिलाई",
  stepCheckAndPack: "जांच और पैकिंग",
  memberBalanceSpeech: "{name}, आपकी सत्यापित शेष राशि {amount} रुपये है।",
  cafeExamplePlaceholder: "जैसे, 15 कॉटन टोट बैग पूरे हुए",
  recordedTrace: "दर्ज ({status}) • ट्रेस {traceId}",
  unitsShort: "इ",
  minutesShort: "मि",
  minutesPerDayShort: "मिनट/दिन",
  stepCounterOfferHint: "प्राप्त होने पर खरीदार का संशोधित प्रस्ताव दर्ज करें।",
  stepNegotiatingHint: "नवीनतम प्रस्ताव की समीक्षा करें या स्वीकृत मूल्य को मंजूरी दें।",
  goToQc: "QC पर जाएं",
  allocationProgressUnits: "{allocated} / {total} इकाइयां",
  unitsLeftShort: "({count} शेष)",
  unitsOverShort: "({count} अधिक)",
  colStep: "चरण",
  colAssigned: "आवंटित",
  colPassed: "पास",
  colTime: "अनुमानित समय",
  solverAlternativesLabel: "विकल्प",
  collapseSidebar: "नेविगेशन छोटा करें",
  expandSidebar: "नेविगेशन बढ़ाएं",
  openNavigation: "नेविगेशन खोलें",
  qcPassedProgress: "{passed} / {assigned} पास",
  unitsToPassLabel: "पास इकाइयां",
  recordPass: "पास दर्ज करें",
  allUnitsPassed: "सभी पास",
  unitsFlaggedLabel: "फ्लैग की गई इकाइयां",
  flagReasonPlaceholder: "फ्लैग करने का कारण (जैसे, असमान सीम मार्जिन)",
  confirmFlag: "फ्लैग की पुष्टि करें",
  flaggedSummary: "{count} इकाई(याँ) फ्लैग की गईं: {reason}",
  couldNotLoadWorkspace: "कार्यक्षेत्र लोड नहीं हो सका।",
  actionFailed: "कार्रवाई विफल रही।",
  couldNotUpdateOrder: "ऑर्डर अपडेट नहीं हो सका।",
  failedSubmit: "जमा करने में विफल",
  failedCreateDraft: "ड्राफ्ट ऑर्डर बनाने में विफल",
  failedRecordQc: "QC दर्ज करने में विफल",
  failedLoadQuotes: "आपूर्तिकर्ता कोट्स लोड करने में विफल",
  failedDraftCounterOffer: "जवाबी प्रस्ताव लिखने में विफल",
  failedSendCounterOffer: "जवाबी प्रस्ताव भेजने में विफल",
  failedLoadBankSummary: "बैंक सारांश लोड करने में विफल",
  failedShareBankSummary: "बैंक सारांश साझा करने में विफल",
  assignMemberAria: "{step} के लिए सदस्य चुनें ({member})",
  decreaseUnitsAria: "{member} के लिए इकाइयाँ घटाएं",
  increaseUnitsAria: "{member} के लिए इकाइयाँ बढ़ाएं",
  unitsForAria: "{member} के लिए इकाइयाँ",
  newMemberForAria: "{step} के लिए नया सदस्य",
  sentCounterOfferLabel: "भेजा गया जवाबी प्रस्ताव",
  flagReasonRequired: "कृपया फ्लैग करने का कारण दर्ज करें।",
  declineOrder: "ऑर्डर अस्वीकार करें",
  declineOrderTitle: "क्या यह ऑर्डर अस्वीकार करें?",
  declineOrderDesc: "ऑर्डर को अस्वीकृत के रूप में चिह्नित किया जाएगा और यह उत्पादन में नहीं जाएगा।",
  confirmDecline: "ऑर्डर अस्वीकार करें",
  acceptOrder: "ऑर्डर स्वीकार करें",
  stepAcceptOrderHint: "मूल्य तय हो गया है। कार्य योजना के लिए ऑर्डर स्वीकार करें।",
};

export const liveStatusKeys: Record<string, TranslationKey> = {
  NOT_STARTED: "liveNOT_STARTED",
  IN_PROGRESS: "liveIN_PROGRESS",
  BLOCKED: "liveBLOCKED",
  SUBMITTED: "liveSUBMITTED",
};

export const stepLabelKeys: Record<string, TranslationKey> = {
  cut: "stepCut",
  stitch: "stepStitch",
  check_and_pack: "stepCheckAndPack",
};

const dictionaries: Record<Language, Record<TranslationKey, string>> = { en, kn, hi };

const dataTranslations: Record<string, { kn: string; hi: string }> = {
  // Seeded member, group, buyer, product, and material names
  "Lakshmi Devi": { kn: "ಲಕ್ಷ್ಮಿ ದೇವಿ", hi: "लक्ष्मी देवी" },
  "Anita Kumari": { kn: "ಅನಿತಾ ಕುಮಾರಿ", hi: "अनीता कुमारी" },
  "Geeta Bai": { kn: "ಗೀತಾ ಬಾಯಿ", hi: "गीता बाई" },
  "Radhaamma": { kn: "ರಾಧಮ್ಮ", hi: "राधम्मा" },
  "Savitha N": { kn: "ಸವಿತಾ ಎನ್", hi: "सविता एन" },
  "Kaveri Mahila Sangha": { kn: "ಕಾವೇರಿ ಮಹಿಳಾ ಸಂಘ", hi: "कावेरी महिला संघ" },
  "Cauvery Mahila Sangha": { kn: "ಕಾವೇರಿ ಮಹಿಳಾ ಸಂಘ", hi: "कावेरी महिला संघ" },
  "Mysuru Gramin Mahila Federation": { kn: "ಮೈಸೂರು ಗ್ರಾಮೀಣ ಮಹಿಳಾ ಒಕ್ಕೂಟ", hi: "मैसूर ग्रामीण महिला महासंघ" },
  "Nanjangud": { kn: "ನಂಜನಗೂಡು", hi: "नंजनगुड" },
  "Deccan Craft Collective": { kn: "ಡೆಕ್ಕನ್ ಕ್ರಾಫ್ಟ್ ಕಲೆಕ್ಟಿವ್", hi: "डेक्कन क्राफ्ट कलेक्टिव" },
  "Cotton Tote Bag": { kn: "ಹತ್ತಿ ಟೋಟ್ ಬ್ಯಾಗ್", hi: "कॉटन टोट बैग" },
  "Organic Cotton Canvas": { kn: "ಸಾವಯವ ಹತ್ತಿ ಕ್ಯಾನ್ವಾಸ್", hi: "ऑर्गेनिक कॉटन कैनवास" },
  "Unknown sender": { kn: "ಅಪರಿಚಿತ ಕಳುಹಿಸಿದವರು", hi: "अज्ञात प्रेषक" },

  // Skills, tools, preferences, rubric statuses
  "cutting": { kn: "ಕತ್ತರಿಸುವುದು", hi: "कटाई" },
  "stitching": { kn: "ಹೊಲಿಗೆ", hi: "सिलाई" },
  "qc": { kn: "ಗುಣಮಟ್ಟ ಪರಿಶೀಲನೆ", hi: "गुणवत्ता जांच" },
  "packing": { kn: "ಪ್ಯಾಕಿಂಗ್", hi: "पैकिंग" },
  "scissors": { kn: "ಕತ್ತರಿ", hi: "कैंची" },
  "sewing_machine": { kn: "ಹೊಲಿಗೆ ಯಂತ್ರ", hi: "सिलाई मशीन" },
  "standard": { kn: "ಸಾಮಾನ್ಯ", hi: "सामान्य" },
  "more": { kn: "ಹೆಚ್ಚು", hi: "अधिक" },
  "less": { kn: "ಕಡಿಮೆ", hi: "कम" },
  "STUB": { kn: "ಕರಡು", hi: "प्रारूप" },
  "AGREED": { kn: "ಒಪ್ಪಲಾಗಿದೆ", hi: "सहमत" },
  "DISAGREEMENT_FLAGGED": { kn: "ಭಿನ್ನಾಭಿಪ್ರಾಯ ಗುರುತಿಸಲಾಗಿದೆ", hi: "असहमति दर्ज" },
  "ACCEPT": { kn: "ಸ್ವೀಕರಿಸಿ", hi: "स्वीकार करें" },
  "COUNTER_OFFER": { kn: "ಪ್ರತಿ-ಪ್ರಸ್ತಾವನೆ", hi: "जवाबी प्रस्ताव" },
  "DECLINE": { kn: "ನಿರಾಕರಿಸಿ", hi: "अस्वीकार करें" },
  "INSUFFICIENT_DATA": { kn: "ಅಪೂರ್ಣ ಮಾಹಿತಿ", hi: "अपर्याप्त डेटा" },

  // Rubric, pricing notes, and demo conversations
  "Stitch tightness": { kn: "ಹೊಲಿಗೆ ಬಿಗಿತ", hi: "सिलाई की मजबूती" },
  "Uniform 10-12 SPI": { kn: "ಏಕರೂಪ 10-12 SPI", hi: "एकसमान 10-12 SPI" },
  "Seam allowance": { kn: "ಹೊಲಿಗೆ ಅಂಚು", hi: "सीम मार्जिन" },
  "1.2 cm +/- 0.2 cm": { kn: "1.2 ಸೆಂ.ಮೀ +/- 0.2 ಸೆಂ.ಮೀ", hi: "1.2 सेमी +/- 0.2 सेमी" },
  "Uneven seam allowance": { kn: "ಅಸಮ ಹೊಲಿಗೆ ಅಂಚು", hi: "असमान सीम मार्जिन" },
  "Configured placeholder assumption (not a live external market feed)": {
    kn: "ಸಂರಚಿತ ತಾತ್ಕಾಲಿಕ ಅಂದಾಜು (ನೇರ ಬಾಹ್ಯ ಮಾರುಕಟ್ಟೆ ದರ ಅಲ್ಲ)",
    hi: "कॉन्फ़िगर किया गया अस्थायी अनुमान (लाइव बाहरी बाज़ार फ़ीड नहीं)",
  },
  "Insufficient catalogue/task cost data to compute a reliable minimum viable price.": {
    kn: "ವಿಶ್ವಾಸಾರ್ಹ ಕನಿಷ್ಠ ಬೆಲೆ ಲೆಕ್ಕಹಾಕಲು ಕ್ಯಾಟಲಾಗ್/ಕಾರ್ಯ ವೆಚ್ಚದ ಮಾಹಿತಿ ಸಾಲದು.",
    hi: "विश्वसनीय न्यूनतम मूल्य की गणना के लिए कैटलॉग/कार्य लागत डेटा अपर्याप्त है।",
  },
  "Group-level aggregates only; zero individual member identities or payouts included.": {
    kn: "ಗುಂಪು ಮಟ್ಟದ ಒಟ್ಟು ಅಂಕಿಅಂಶಗಳು ಮಾತ್ರ; ವೈಯಕ್ತಿಕ ಸದಸ್ಯರ ಗುರುತು ಅಥವಾ ಪಾವತಿಗಳು ಸೇರಿಲ್ಲ.",
    hi: "केवल समूह-स्तरीय कुल आँकड़े; किसी भी व्यक्तिगत सदस्य की पहचान या भुगतान शामिल नहीं है।",
  },
  "Packing team": { kn: "ಪ್ಯಾಕಿಂಗ್ ತಂಡ", hi: "पैकिंग टीम" },
  "Materials circle": { kn: "ಸಾಮಗ್ರಿ ಗುಂಪು", hi: "सामग्री समूह" },
  "Quality circle": { kn: "ಗುಣಮಟ್ಟ ಗುಂಪು", hi: "गुणवत्ता समूह" },
  "The packing labels are ready for collection.": {
    kn: "ಪ್ಯಾಕಿಂಗ್ ಲೇಬಲ್‌ಗಳು ಸಂಗ್ರಹಿಸಲು ಸಿದ್ಧವಾಗಿವೆ.",
    hi: "पैकिंग लेबल संग्रह के लिए तैयार हैं।",
  },
  "The canvas swatches are at the workshop.": {
    kn: "ಕ್ಯಾನ್ವಾಸ್ ಮಾದರಿಗಳು ಕಾರ್ಯಾಗಾರದಲ್ಲಿವೆ.",
    hi: "कैनवास के नमूने कार्यशाला में हैं।",
  },
  "I’ll check the seams before we pack the first batch.": {
    kn: "ಮೊದಲ ಬ್ಯಾಚ್ ಪ್ಯಾಕ್ ಮಾಡುವ ಮೊದಲು ನಾನು ಹೊಲಿಗೆಗಳನ್ನು ಪರಿಶೀಲಿಸುತ್ತೇನೆ.",
    hi: "पहला बैच पैक करने से पहले मैं सिलाई की जांच करूंगी।",
  },
  "I'll check the seams before we pack the first batch.": {
    kn: "ಮೊದಲ ಬ್ಯಾಚ್ ಪ್ಯಾಕ್ ಮಾಡುವ ಮೊದಲು ನಾನು ಹೊಲಿಗೆಗಳನ್ನು ಪರಿಶೀಲಿಸುತ್ತೇನೆ.",
    hi: "पहला बैच पैक करने से पहले मैं सिलाई की जांच करूंगी।",
  },
  "Could we get two more rolls of lining fabric for the tote bags?": {
    kn: "ಟೋಟ್ ಬ್ಯಾಗ್‌ಗಳಿಗಾಗಿ ಇನ್ನೂ ಎರಡು ರೋಲ್ ಲೈನಿಂಗ್ ಬಟ್ಟೆ ತರಬಹುದೇ?",
    hi: "क्या हमें टोट बैग के लिए लाइनिंग कपड़े के दो और रोल मिल सकते हैं?",
  },
  "I’ll arrange the lining today and update the order.": {
    kn: "ನಾನು ಇಂದೇ ಲೈನಿಂಗ್ ವ್ಯವಸ್ಥೆ ಮಾಡಿ ಆರ್ಡರ್ ಅನ್ನು ನವೀಕರಿಸುತ್ತೇನೆ.",
    hi: "मैं आज ही लाइनिंग की व्यवस्था करके ऑर्डर अपडेट कर दूंगी।",
  },
  "I'll arrange the lining today and update the order.": {
    kn: "ನಾನು ಇಂದೇ ಲೈನಿಂಗ್ ವ್ಯವಸ್ಥೆ ಮಾಡಿ ಆರ್ಡರ್ ಅನ್ನು ನವೀಕರಿಸುತ್ತೇನೆ.",
    hi: "मैं आज ही लाइनिंग की व्यवस्था करके ऑर्डर अपडेट कर दूंगी।",
  },
  "The first tote sample is stitched. Here’s the seam detail.": {
    kn: "ಮೊದಲ ಟೋಟ್ ಮಾದರಿಯನ್ನು ಹೊಲಿಯಲಾಗಿದೆ. ಹೊಲಿಗೆಯ ವಿವರ ಇಲ್ಲಿದೆ.",
    hi: "पहला टोट नमूना सिल गया है। यहाँ सिलाई का विवरण है।",
  },
  "The first tote sample is stitched. Here's the seam detail.": {
    kn: "ಮೊದಲ ಟೋಟ್ ಮಾದರಿಯನ್ನು ಹೊಲಿಯಲಾಗಿದೆ. ಹೊಲಿಗೆಯ ವಿವರ ಇಲ್ಲಿದೆ.",
    hi: "पहला टोट नमूना सिल गया है। यहाँ सिलाई का विवरण है।",
  },
  "Voice or media message": {
    kn: "ಧ್ವನಿ ಅಥವಾ ಮೀಡಿಯಾ ಸಂದೇಶ",
    hi: "वॉइस या मीडिया संदेश",
  },
  "Welcome to SakhiSetu. Your work and pay records are yours to verify anytime.": {
    kn: "SakhiSetu ಗೆ ಸ್ವಾಗತ. ನಿಮ್ಮ ಕೆಲಸ ಮತ್ತು ಪಾವತಿ ದಾಖಲೆಗಳನ್ನು ನೀವು ಯಾವಾಗ ಬೇಕಾದರೂ ಪರಿಶೀಲಿಸಬಹುದು.",
    hi: "SakhiSetu में आपका स्वागत है। आपके कार्य और भुगतान रिकॉर्ड कभी भी जांचने के लिए आपके हैं।",
  },
  "No payout happens without group review.": {
    kn: "ಗುಂಪಿನ ಪರಿಶೀಲನೆಯಿಲ್ಲದೆ ಯಾವುದೇ ಪಾವತಿ ನಡೆಯುವುದಿಲ್ಲ.",
    hi: "समूह समीक्षा के बिना कोई भुगतान नहीं होता।",
  },
  "You can now continue with your message.": {
    kn: "ನೀವು ಈಗ ನಿಮ್ಮ ಸಂದೇಶದೊಂದಿಗೆ ಮುಂದುವರಿಯಬಹುದು.",
    hi: "अब आप अपना संदेश जारी रख सकती हैं।",
  },
  "You are on the rotating review committee for this cycle.": {
    kn: "ಈ ಚಕ್ರದ ಸರದಿ ಪರಿಶೀಲನಾ ಸಮಿತಿಯಲ್ಲಿ ನೀವಿದ್ದೀರಿ.",
    hi: "आप इस चक्र की चक्रिय समीक्षा समिति में हैं।",
  },
  "The rotating member committee is reviewing the group split.": {
    kn: "ಸರದಿ ಸದಸ್ಯರ ಸಮಿತಿಯು ಗುಂಪಿನ ಹಂಚಿಕೆಯನ್ನು ಪರಿಶೀಲಿಸುತ್ತಿದೆ.",
    hi: "चक्रिय सदस्य समिति समूह के विभाजन की समीक्षा कर रही है।",
  },
  "Review and confirm or flag any concern.": {
    kn: "ಪರಿಶೀಲಿಸಿ ಮತ್ತು ದೃಢೀಕರಿಸಿ ಅಥವಾ ಯಾವುದೇ ಆಕ್ಷೇಪಣೆ ಗುರುತಿಸಿ.",
    hi: "समीक्षा करें और पुष्टि करें या किसी चिंता को चिह्नित करें।",
  },
  "No action needed now; you will receive the group approval notice before disbursement.": {
    kn: "ಈಗ ಯಾವುದೇ ಕ್ರಮ ಅಗತ್ಯವಿಲ್ಲ; ಪಾವತಿಯ ಮೊದಲು ನಿಮಗೆ ಗುಂಪಿನ ಅನುಮೋದನೆ ಸೂಚನೆ ಬರುತ್ತದೆ.",
    hi: "अभी किसी कार्रवाई की आवश्यकता नहीं है; वितरण से पहले आपको समूह स्वीकृति सूचना मिलेगी।",
  },
  "This record is saved and replayable anytime.": {
    kn: "ಈ ದಾಖಲೆಯನ್ನು ಉಳಿಸಲಾಗಿದೆ ಮತ್ತು ಯಾವಾಗ ಬೇಕಾದರೂ ಮತ್ತೆ ಕೇಳಬಹುದು.",
    hi: "यह रिकॉर्ड सहेजा गया है और कभी भी दोबारा सुना जा सकता है।",
  },
  "Confirm if accurate, or raise a contest before the window closes.": {
    kn: "ಸರಿಯಾಗಿದ್ದರೆ ದೃಢೀಕರಿಸಿ, ಅಥವಾ ಅವಧಿ ಮುಗಿಯುವ ಮೊದಲು ಆಕ್ಷೇಪಣೆ ಸಲ್ಲಿಸಿ.",
    hi: "यदि सही है तो पुष्टि करें, या अवधि समाप्त होने से पहले आपत्ति दर्ज करें।",
  },
  "Request 48-hour deadline extension from buyer": {
    kn: "ಖರೀದಿದಾರರಿಂದ 48 ಗಂಟೆಗಳ ಗಡುವು ವಿಸ್ತರಣೆ ವಿನಂತಿಸಿ",
    hi: "खरीदार से 48 घंटे की समय-सीमा बढ़ाने का अनुरोध करें",
  },
};

export function localizeData(text: string | null | undefined, lang: Language): string {
  if (!text) return "";
  if (lang === "en") return text;
  const exact = dataTranslations[text];
  if (exact) return exact[lang];

  // Dynamic patterns from seed/orchestrator/payout/recovery/pricing
  let m = text.match(/^New order:\s*(\d+)\s+(.+?)\s+pieces at Rs\s*([0-9.]+)\s+per piece,\s*due in\s*(\d+)\s+days$/i);
  if (m) {
    const [, qty, prod, price, days] = m;
    const lp = localizeData(prod, lang);
    return lang === "kn"
      ? `ಹೊಸ ಆರ್ಡರ್: ${days} ದಿನಗಳಲ್ಲಿ, ಪ್ರತಿ ತುಂಡಿಗೆ ₹${price} ದರದಲ್ಲಿ ${qty} ${lp} ತುಂಡುಗಳು`
      : `नया ऑर्डर: ${days} दिनों में, ₹${price} प्रति इकाई पर ${qty} ${lp} इकाइयाँ`;
  }

  m = text.match(/^New order:\s*(\d+)\s+(.+?)\s+at Rs\s*([0-9.]+)\s+in\s*(\d+)\s+days\.?\s*(.*)$/i);
  if (m) {
    const [, qty, prod, price, days, notes] = m;
    const lp = localizeData(prod, lang);
    const tail = notes ? ` ${notes}` : "";
    return lang === "kn"
      ? `ಹೊಸ ಆರ್ಡರ್: ${days} ದಿನಗಳಲ್ಲಿ, ₹${price} ದರದಲ್ಲಿ ${qty} ${lp}.${tail}`
      : `नया ऑर्डर: ${days} दिनों में, ₹${price} पर ${qty} ${lp}.${tail}`;
  }

  m = text.match(/^Order\s+(\S+)\s+payout of ₹([0-9.]+)\s+is pending group review\.$/);
  if (m) {
    const [, code, amt] = m;
    return lang === "kn"
      ? `ಆರ್ಡರ್ ${code} ರ ₹${amt} ಪಾವತಿ ಗುಂಪಿನ ಪರಿಶೀಲನೆಗೆ ಬಾಕಿ ಇದೆ.`
      : `ऑर्डर ${code} का ₹${amt} भुगतान समूह समीक्षा के लिए लंबित है।`;
  }

  m = text.match(/^GROUP DECISION: Payout of ₹([0-9.]+) for (\S+) was approved by the rotating committee \((\d+)\/(\d+)\)\.$/);
  if (m) {
    const [, amt, code, a, b] = m;
    return lang === "kn"
      ? `ಗುಂಪಿನ ನಿರ್ಧಾರ: ${code} ಗಾಗಿ ₹${amt} ಪಾವತಿಯನ್ನು ಸರದಿ ಸಮಿತಿಯು (${a}/${b}) ಅನುಮೋದಿಸಿದೆ.`
      : `समूह निर्णय: ${code} के लिए ₹${amt} का भुगतान चक्रिय समिति (${a}/${b}) द्वारा स्वीकृत किया गया।`;
  }

  m = text.match(/^Contest window is open for (\d+)h for any member\.$/);
  if (m) {
    return lang === "kn"
      ? `ಯಾವುದೇ ಸದಸ್ಯರಿಗಾಗಿ ಆಕ್ಷೇಪಣೆ ಅವಧಿ ${m[1]} ಗಂಟೆಗಳವರೆಗೆ ತೆರೆದಿದೆ.`
      : `किसी भी सदस्य के लिए आपत्ति अवधि ${m[1]} घंटे के लिए खुली है।`;
  }

  m = text.match(/^Your earnings for (\S+): (\d+) passed units = ₹([0-9.]+)\.$/);
  if (m) {
    const [, code, units, amt] = m;
    return lang === "kn"
      ? `${code} ಗಾಗಿ ನಿಮ್ಮ ಗಳಿಕೆ: ${units} ತೇರ್ಗಡೆ ಘಟಕಗಳು = ₹${amt}.`
      : `${code} के लिए आपकी कमाई: ${units} पास इकाइयाँ = ₹${amt}।`;
  }

  m = text.match(/^Reassign (\d+) remaining units to (?:members with free capacity|another member)$/);
  if (m) {
    return lang === "kn"
      ? `ಬಾಕಿ ಇರುವ ${m[1]} ಘಟಕಗಳನ್ನು ಲಭ್ಯವಿರುವ ಸದಸ್ಯರಿಗೆ ಮರುಹಂಚಿಕೆ ಮಾಡಿ`
      : `शेष ${m[1]} इकाइयों को उपलब्ध सदस्यों को पुनः आवंटित करें`;
  }

  m = text.match(/^Buyer offer is below MVP ₹([0-9.]+)\/unit by ₹([0-9.]+)\/unit\.$/);
  if (m) {
    return lang === "kn"
      ? `ಖರೀದಿದಾರರ ದರ ಕನಿಷ್ಠ ಬೆಲೆ ₹${m[1]}/ಘಟಕಕ್ಕಿಂತ ₹${m[2]}/ಘಟಕ ಕಡಿಮೆ ಇದೆ.`
      : `खरीदार का प्रस्ताव न्यूनतम मूल्य ₹${m[1]}/इकाई से ₹${m[2]}/इकाई कम है।`;
  }

  // Replace known names inside longer sentences (e.g., solver explanations)
  let out = text;
  for (const [eng, trans] of Object.entries(dataTranslations)) {
    if (eng.length >= 4 && out.includes(eng)) {
      out = out.replaceAll(eng, trans[lang]);
    }
  }
  return out;
}

export interface FormattedSolverExplanation {
  summary: string;
  alternatives: string[];
}

function formatAlternativeItem(item: string, lang: Language): string {
  const trimmed = item.trim().replace(/\.$/, "");
  if (!trimmed) return "";
  if (/^sole eligible member$/i.test(trimmed)) {
    return lang === "kn"
      ? "ಇವರೇ ಏಕೈಕ ಅರ್ಹ ಸದಸ್ಯರು"
      : lang === "hi"
        ? "एकमात्र पात्र सदस्य"
        : "Only eligible member";
  }

  let m = trimmed.match(/^(.+?)\s+excluded\s+\((.+)\)$/i);
  if (m) {
    const name = localizeData(m[1], lang);
    const reason = localizeData(m[2].replaceAll("_", " "), lang);
    return lang === "kn"
      ? `${name} ಹೊರಗಿಡಲಾಗಿದೆ (${reason})`
      : lang === "hi"
        ? `${name} बाहर (${reason})`
        : `${name} — excluded (${reason})`;
  }

  m = trimmed.match(/^(.+?)\s+at capacity\s+\((\d+)%\s+used,\s*(\d+)m\s+slack\)$/i);
  if (m) {
    const name = localizeData(m[1], lang);
    const [, , pct, slack] = m;
    return lang === "kn"
      ? `${name} ಪೂರ್ಣ ಸಾಮರ್ಥ್ಯದಲ್ಲಿ (${pct}% ಬಳಕೆ, ${slack} ನಿಮಿಷ ಬಾಕಿ)`
      : lang === "hi"
        ? `${name} पूर्ण क्षमता पर (${pct}% उपयोग, ${slack} मिनट शेष)`
        : `${name} — at capacity (${pct}% used, ${slack} min free)`;
  }

  m = trimmed.match(/^(.+?)\s+balanced at\s+(\d+)%\s+\((\d+)m\s+slack\)$/i);
  if (m) {
    const name = localizeData(m[1], lang);
    const [, , pct, slack] = m;
    return lang === "kn"
      ? `${name} ಸಮತೋಲಿತ (${pct}% ಬಳಕೆ, ${slack} ನಿಮಿಷ ಲಭ್ಯ)`
      : lang === "hi"
        ? `${name} संतुलित (${pct}% उपयोग, ${slack} मिनट उपलब्ध)`
        : `${name} — ${pct}% utilized (${slack} min free)`;
  }

  return localizeData(trimmed, lang);
}

export function formatSolverExplanation(
  text: string | null | undefined,
  lang: Language,
): FormattedSolverExplanation {
  if (!text) return { summary: "", alternatives: [] };

  const match = text.match(
    /^CP-SAT\s+([A-Z_]+):\s+assigned\s+(\d+)u\s+\((\d+(?:\.\d+)?)m\)\s+to\s+(.+?)\s+\[([^\]]+)\]\.\s*(?:Alternatives:\s*(.+?)\.?)?$/i,
  );
  if (match) {
    const [, statusWord, units, mins, rawName, bracketDetails, rawAlts] = match;
    const memberName = localizeData(rawName, lang);

    const detailMatch = bracketDetails.match(
      /^(\d+)%\s+of\s+(\d+)m\s+cap,\s*(?:capacity binding\s+\()?(\d+)m\s+slack remaining\)?;\s*fairness max=(\d+)%(?:;\s*workload preference='([^']+)' applied as soft constraint)?$/i,
    );

    let detailText = bracketDetails;
    if (detailMatch) {
      const [, utilPct, capMins, slackMins, fairnessMax, pref] = detailMatch;
      const localizedPref = pref ? localizeData(pref, lang) : "";
      if (lang === "kn") {
        detailText = `${capMins} ನಿಮಿಷ ಸಾಮರ್ಥ್ಯದ ${utilPct}% ಬಳಕೆ, ${slackMins} ನಿಮಿಷ ಬಾಕಿ (ಗುಂಪಿನ ಗರಿಷ್ಠ ಸಮಾನತೆ ${fairnessMax}%)${pref ? `, ಕೆಲಸದ ಆದ್ಯತೆ: ${localizedPref}` : ""}`;
      } else if (lang === "hi") {
        detailText = `${capMins} मिनट क्षमता का ${utilPct}% उपयोग, ${slackMins} मिनट शेष (समूह समानता अधिकतम ${fairnessMax}%)${pref ? `, कार्य प्राथमिकता: ${localizedPref}` : ""}`;
      } else {
        detailText = `${utilPct}% of ${capMins} min daily capacity used, ${slackMins} min free (fairness cap ${fairnessMax}%)${pref ? `, workload preference: ${pref}` : ""}`;
      }
    }

    const summary =
      lang === "kn"
        ? `CP-SAT ${statusWord}: ${memberName} ಅವರಿಗೆ ${units} ಘಟಕಗಳು (${mins} ನಿಮಿಷ) ನಿಯೋಜಿಸಲಾಗಿದೆ — ${detailText}.`
        : lang === "hi"
          ? `CP-SAT ${statusWord}: ${memberName} को ${units} इकाइयाँ (${mins} मिनट) आवंटित — ${detailText}।`
          : `CP-SAT ${statusWord}: Assigned ${units} units (${mins} min) to ${memberName} — ${detailText}.`;

    const alternatives = rawAlts
      ? rawAlts
          .split(/\s*;\s*/)
          .map((item) => formatAlternativeItem(item, lang))
          .filter(Boolean)
      : [];

    return { summary, alternatives };
  }

  const zeroMatch = text.match(
    /^CP-SAT\s+([A-Z_]+):\s+0u assigned to\s+(.+?)\s+\(workload preference='([^']+)' recorded but not honored:\s*(.+)\)\.?$/i,
  );
  if (zeroMatch) {
    const [, statusWord, rawName, pref, reasons] = zeroMatch;
    const memberName = localizeData(rawName, lang);
    const lPref = localizeData(pref, lang);
    const lReasons = localizeData(reasons, lang);
    const summary =
      lang === "kn"
        ? `CP-SAT ${statusWord}: ${memberName} ಅವರಿಗೆ 0 ಘಟಕಗಳು (ಆದ್ಯತೆ '${lPref}' ಅನ್ವಯಿಸಲಾಗಲಿಲ್ಲ: ${lReasons}).`
        : lang === "hi"
          ? `CP-SAT ${statusWord}: ${memberName} को 0 इकाइयाँ (प्राथमिकता '${lPref}' लागू नहीं हो सकी: ${lReasons})।`
          : `CP-SAT ${statusWord}: 0 units assigned to ${memberName} (preference '${pref}': ${reasons}).`;
    return { summary, alternatives: [] };
  }

  const altSplit = text.split(/\.\s*Alternatives:\s*/i);
  if (altSplit.length > 1) {
    return {
      summary: localizeData(altSplit[0].trim(), lang) + ".",
      alternatives: altSplit[1]
        .split(/\s*;\s*/)
        .map((item) => formatAlternativeItem(item, lang))
        .filter(Boolean),
    };
  }

  return { summary: localizeData(text, lang), alternatives: [] };
}

export function localeTag(lang: Language): string {
  return lang === "kn" ? "kn-IN" : lang === "hi" ? "hi-IN" : "en-IN";
}

interface I18nContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  tData: (text: string | null | undefined) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

function readStoredLang(): Language {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "en" || saved === "kn" || saved === "hi") return saved;
  } catch {
    // ignore storage errors
  }
  return "en";
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>(readStoredLang);

  const setLang = useCallback((next: Language) => {
    setLangState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const t = useCallback(
    (key: TranslationKey, vars?: Record<string, string | number>): string => {
      let text = dictionaries[lang][key] ?? en[key];
      if (vars) {
        for (const [k, v] of Object.entries(vars)) {
          text = text.replaceAll(`{${k}}`, String(v));
        }
      }
      return text;
    },
    [lang],
  );

  const tData = useCallback(
    (text: string | null | undefined): string => {
      return localizeData(text, lang);
    },
    [lang],
  );

  const value = useMemo(() => ({ lang, setLang, t, tData }), [lang, setLang, t, tData]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used within I18nProvider");
  return ctx;
}
