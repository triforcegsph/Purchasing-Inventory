import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../core/theme/app_theme.dart';
import '../models/erp_models.dart';
import '../providers/auth_provider.dart';
import '../providers/erp_provider.dart';
import '../widgets/enterprise_widgets.dart';
import '../widgets/responsive_layout.dart';
import '../widgets/status_badge.dart';

class DashboardScreen extends StatelessWidget {
  final VoidCallback onOpenRequests;
  final VoidCallback onOpenNewPr;
  final VoidCallback onOpenBoq;
  final VoidCallback onOpenPqto;
  final VoidCallback onOpenPo;
  final VoidCallback onOpenWithdrawal;
  final VoidCallback onOpenTracking;
  final ValueChanged<PrRecord> onOpenPrDetail;

  const DashboardScreen({
    super.key,
    required this.onOpenRequests,
    required this.onOpenNewPr,
    required this.onOpenBoq,
    required this.onOpenPqto,
    required this.onOpenPo,
    required this.onOpenWithdrawal,
    required this.onOpenTracking,
    required this.onOpenPrDetail,
  });

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();
    final erp = context.watch<ErpProvider>();
    final user = auth.user;
    final perms = auth.permissions;
    final dashboard = erp.dashboard;
    final isApplicant = user?.isApplicant == true;
    final isApprover = !isApplicant;
    final isTablet = Responsive.isTablet(context);
    final dashboardTitle = '${(user?.role ?? 'USER').toUpperCase()} DASHBOARD';

    final statusCard = EnterpriseCard(
      title: isApprover ? 'Requisition Review Breakdown' : 'Purchase Requisition Summary',
      child: StatusDistributionBar(
        segments: isApprover
            ? [
                (
                  label: 'Pending',
                  count: dashboard?.metrics['pendingApproval'] ?? 0,
                  color: const Color(0xFFD97706),
                ),
                (
                  label: 'Approved',
                  count: dashboard?.metrics['approved'] ?? 0,
                  color: AppColors.success,
                ),
                (
                  label: 'Rejected',
                  count: dashboard?.metrics['rejected'] ?? 0,
                  color: AppColors.danger,
                ),
              ]
            : [
                (
                  label: 'Pending',
                  count: dashboard?.metrics['pending'] ?? 0,
                  color: const Color(0xFFD97706),
                ),
                (
                  label: 'Approved',
                  count: dashboard?.metrics['approved'] ?? 0,
                  color: AppColors.success,
                ),
                (
                  label: 'Returned',
                  count: dashboard?.metrics['rejected'] ?? 0,
                  color: AppColors.danger,
                ),
                (
                  label: 'Drafts',
                  count: dashboard?.metrics['drafts'] ?? 0,
                  color: AppColors.textMuted,
                ),
              ],
      ),
    );

    final quickActionsCard = EnterpriseCard(
      title: 'Quick Actions',
      child: Wrap(
        spacing: 8,
        runSpacing: 8,
        children: [
          if (perms.canApprovePr)
            _QuickActionButton(
              icon: Icons.fact_check_outlined,
              label: 'Approval Queue',
              primary: true,
              onTap: onOpenRequests,
            ),
          if (perms.canCreatePr)
            _QuickActionButton(
              icon: Icons.note_add_outlined,
              label: 'New PR',
              primary: !perms.canApprovePr,
              onTap: onOpenNewPr,
            ),
          if (perms.canAccessWithdrawal)
            _QuickActionButton(
              icon: Icons.outbox_outlined,
              label: 'Withdrawal',
              onTap: onOpenWithdrawal,
            ),
          _QuickActionButton(
            icon: Icons.table_chart_outlined,
            label: 'BOQ',
            onTap: onOpenBoq,
          ),
          _QuickActionButton(
            icon: Icons.calculate_outlined,
            label: 'PQTO',
            onTap: onOpenPqto,
          ),
          if (perms.canViewPo)
            _QuickActionButton(
              icon: Icons.shopping_cart_outlined,
              label: 'Purchase Orders',
              onTap: onOpenPo,
            ),
          _QuickActionButton(
            icon: Icons.alt_route,
            label: 'Tracking',
            onTap: onOpenTracking,
          ),
        ],
      ),
    );

    final recentPrsCard = EnterpriseCard(
      title: isApprover ? 'Pending Approval Queue' : 'Recent Purchase Requisitions',
      trailing: TextButton(
        onPressed: onOpenRequests,
        style: TextButton.styleFrom(
          padding: EdgeInsets.zero,
          minimumSize: Size.zero,
          tapTargetSize: MaterialTapTargetSize.shrinkWrap,
        ),
        child: const Text('View All', style: TextStyle(fontSize: 11.5)),
      ),
      padding: EdgeInsets.zero,
      child: (dashboard?.recentPrs.isEmpty ?? true)
          ? Padding(
              padding: const EdgeInsets.all(16),
              child: Text(
                isApprover
                    ? 'No pending Purchase Requisitions waiting for approval.'
                    : 'No Purchase Requisitions yet. Tap "New PR" to create one.',
                style: const TextStyle(fontSize: 12, color: AppColors.textMuted),
              ),
            )
          : Column(
              children: dashboard!.recentPrs.map((pr) {
                return InkWell(
                  onTap: () => onOpenPrDetail(pr),
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                    decoration: const BoxDecoration(
                      border: Border(bottom: BorderSide(color: AppColors.divider)),
                    ),
                    child: Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  Text(
                                    pr.prNo,
                                    style: const TextStyle(
                                      fontFamily: 'monospace',
                                      fontWeight: FontWeight.w700,
                                      fontSize: 12.5,
                                      color: AppColors.primaryBlueDark,
                                    ),
                                  ),
                                  const SizedBox(width: 8),
                                  StatusBadge(status: pr.status, compact: true),
                                ],
                              ),
                              const SizedBox(height: 3),
                              Text(
                                '${pr.applicant} • ${pr.items.length} item(s) • ${pr.pqtoNo}',
                                style: const TextStyle(
                                  fontSize: 11.5,
                                  color: AppColors.textMuted,
                                ),
                              ),
                            ],
                          ),
                        ),
                        const Icon(
                          Icons.chevron_right,
                          size: 18,
                          color: AppColors.textHint,
                        ),
                      ],
                    ),
                  ),
                );
              }).toList(),
            ),
    );

    final recentActivitiesCard = EnterpriseCard(
      title: isApprover ? 'Recent Approval Activities' : 'Recent Activities',
      padding: EdgeInsets.zero,
      child: (dashboard?.recentActivities.isEmpty ?? true)
          ? const Padding(
              padding: EdgeInsets.all(16),
              child: Text(
                'No recent activity recorded.',
                style: TextStyle(fontSize: 12, color: AppColors.textMuted),
              ),
            )
          : Column(
              children: dashboard!.recentActivities.map((log) {
                return Container(
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
                  decoration: const BoxDecoration(
                    border: Border(bottom: BorderSide(color: AppColors.divider)),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1),
                            decoration: BoxDecoration(
                              color: AppColors.softBlueBg,
                              borderRadius: BorderRadius.circular(2),
                            ),
                            child: Text(
                              log.module,
                              style: const TextStyle(
                                fontSize: 10,
                                fontWeight: FontWeight.w700,
                                color: AppColors.deepBlueText,
                              ),
                            ),
                          ),
                          const SizedBox(width: 6),
                          Expanded(
                            child: Text(
                              '${log.docNo} — ${log.action}',
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 3),
                      Text(
                        log.comments,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 11.5,
                          color: AppColors.textMuted,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        '${log.adminOrUser} • ${log.timestamp}',
                        style: const TextStyle(
                          fontSize: 10.5,
                          fontFamily: 'monospace',
                          color: AppColors.textHint,
                        ),
                      ),
                    ],
                  ),
                );
              }).toList(),
            ),
    );

    return RefreshIndicator(
      onRefresh: () => erp.loadInitialData(
        permissions: auth.permissions,
      ),
      child: ListView(
        padding: EdgeInsets.all(isTablet ? 16 : 12),
        children: [
          if (erp.error != null) ...[
            EnterpriseBanner(
              message: erp.error!,
              onRetry: () => erp.loadDashboard(),
            ),
            const SizedBox(height: 10),
          ],

          // Role & Project Context Header Card (Light / Indigo Web Style)
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: AppColors.indigo,
              borderRadius: BorderRadius.circular(10),
              boxShadow: AppColors.cardShadow,
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        dashboardTitle,
                        style: const TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w700,
                          letterSpacing: 0.7,
                          color: AppColors.accentLightBlue,
                        ),
                      ),
                    ),
                    StatusBadge(
                      status: dashboard?.boqStatus ?? erp.boqStatus,
                      compact: true,
                    ),
                  ],
                ),
                const SizedBox(height: 6),
                Text(
                  user?.fullName ?? '',
                  style: const TextStyle(
                    fontSize: 17,
                    fontWeight: FontWeight.w800,
                    color: Colors.white,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  '${erp.activeProject.name} • ${erp.activeProject.jobNo}',
                  style: const TextStyle(
                    fontSize: 12,
                    fontFamily: 'monospace',
                    color: Color(0xFFCBD5E1),
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  erp.activeProject.description,
                  style: const TextStyle(
                    fontSize: 11.5,
                    color: Color(0xFFDBEAFE),
                  ),
                ),
              ],
            ),
          ),

          const SizedBox(height: 12),

          // KPI Grid (Role & Screen-Size Adaptive)
          if (isApprover)
            _buildApproverKpis(dashboard, isTablet: isTablet)
          else
            _buildApplicantKpis(dashboard, isTablet: isTablet),

          const SizedBox(height: 12),

          if (isTablet) ...[
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(child: statusCard),
                const SizedBox(width: 12),
                Expanded(child: quickActionsCard),
              ],
            ),
            const SizedBox(height: 12),
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(child: recentPrsCard),
                const SizedBox(width: 12),
                Expanded(child: recentActivitiesCard),
              ],
            ),
          ] else ...[
            statusCard,
            const SizedBox(height: 12),
            quickActionsCard,
            const SizedBox(height: 12),
            recentPrsCard,
            const SizedBox(height: 12),
            recentActivitiesCard,
          ],

          const SizedBox(height: 20),
        ],
      ),
    );
  }

  Widget _buildApplicantKpis(DashboardData? d, {required bool isTablet}) {
    final m = d?.metrics ?? {};
    final cards = [
      KpiCard(
        label: 'Total Purchase Requisitions',
        value: m['totalPrs'] ?? 0,
        accentColor: AppColors.primaryBlue,
        icon: Icons.assignment_outlined,
      ),
      KpiCard(
        label: 'Pending Approval',
        value: m['pending'] ?? 0,
        accentColor: const Color(0xFFD97706),
        icon: Icons.hourglass_top,
      ),
      KpiCard(
        label: 'Approved Requests',
        value: m['approved'] ?? 0,
        accentColor: AppColors.success,
        icon: Icons.check_circle_outline,
      ),
      KpiCard(
        label: 'Returned / Rejected',
        value: m['rejected'] ?? 0,
        accentColor: AppColors.danger,
        icon: Icons.undo,
      ),
      KpiCard(
        label: 'Draft Requests',
        value: m['drafts'] ?? 0,
        accentColor: AppColors.textSecondary,
        icon: Icons.edit_note,
      ),
      KpiCard(
        label: 'Withdrawals',
        value: m['totalWithdrawals'] ?? 0,
        accentColor: AppColors.primaryBlueDark,
        icon: Icons.outbox_outlined,
      ),
    ];

    return GridView.count(
      crossAxisCount: isTablet ? 3 : 2,
      crossAxisSpacing: 10,
      mainAxisSpacing: 10,
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      childAspectRatio: isTablet ? 2.4 : 1.75,
      children: cards,
    );
  }

  Widget _buildApproverKpis(DashboardData? d, {required bool isTablet}) {
    final m = d?.metrics ?? {};
    return GridView.count(
      crossAxisCount: isTablet ? 4 : 2,
      crossAxisSpacing: 10,
      mainAxisSpacing: 10,
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      childAspectRatio: isTablet ? 2.1 : 1.75,
      children: [
        KpiCard(
          label: 'Pending Approval Queue',
          value: m['pendingApproval'] ?? 0,
          accentColor: const Color(0xFFD97706),
          icon: Icons.pending_actions,
        ),
        KpiCard(
          label: 'Total Reviewed',
          value: m['totalReviewed'] ?? 0,
          accentColor: AppColors.primaryBlue,
          icon: Icons.fact_check_outlined,
        ),
        KpiCard(
          label: 'Approved Requests',
          value: m['approved'] ?? 0,
          accentColor: AppColors.success,
          icon: Icons.check_circle_outline,
        ),
        KpiCard(
          label: 'Rejected / Returned',
          value: m['rejected'] ?? 0,
          accentColor: AppColors.danger,
          icon: Icons.cancel_outlined,
        ),
      ],
    );
  }
}

class _QuickActionButton extends StatelessWidget {
  final IconData icon;
  final String label;
  final bool primary;
  final VoidCallback onTap;

  const _QuickActionButton({
    required this.icon,
    required this.label,
    required this.onTap,
    this.primary = false,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(6),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
        decoration: BoxDecoration(
          color: primary ? AppColors.primaryBlue : AppColors.headerSurface,
          border: Border.all(
            color: primary ? AppColors.primaryBlue : AppColors.inputBorder,
          ),
          borderRadius: BorderRadius.circular(6),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(
              icon,
              size: 16,
              color: primary ? Colors.white : AppColors.primaryBlueDark,
            ),
            const SizedBox(width: 6),
            Text(
              label,
              style: TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w600,
                color: primary ? Colors.white : AppColors.textPrimary,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
