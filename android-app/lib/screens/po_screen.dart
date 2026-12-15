import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';
import '../core/theme/app_theme.dart';
import '../models/erp_models.dart';
import '../providers/auth_provider.dart';
import '../providers/erp_provider.dart';
import '../widgets/attachment_widgets.dart';
import '../widgets/enterprise_widgets.dart';
import '../widgets/responsive_layout.dart';
import '../widgets/status_badge.dart';

class PoScreen extends StatefulWidget {
  final bool embedded;

  const PoScreen({super.key, this.embedded = false});

  @override
  State<PoScreen> createState() => _PoScreenState();
}

class _PoScreenState extends State<PoScreen> {
  String _search = '';
  final _currency = NumberFormat.currency(symbol: '₱', decimalDigits: 2);

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();
    final erp = context.watch<ErpProvider>();
    final isTablet = Responsive.isTablet(context);

    if (!auth.permissions.canViewPo) {
      return Scaffold(
        backgroundColor: AppColors.canvas,
        appBar: widget.embedded
            ? null
            : AppBar(title: const Text('PO — Purchase Orders')),
        body: const EmptyStateView(
          icon: Icons.lock_outline,
          title: 'Access Restricted',
          subtitle: 'Purchase Orders module is not authorized for Applicant/Requestor. Track procurement progress via End-to-End Tracking.',
        ),
      );
    }

    final filtered = erp.pos.where((po) {
      final q = _search.trim().toLowerCase();
      return q.isEmpty ||
          po.poNo.toLowerCase().contains(q) ||
          po.prNo.toLowerCase().contains(q) ||
          po.refDocNo.toLowerCase().contains(q) ||
          po.iaas2RefNo.toLowerCase().contains(q) ||
          po.vendor.toLowerCase().contains(q) ||
          po.status.toLowerCase().contains(q);
    }).toList();

    return Scaffold(
      backgroundColor: AppColors.canvas,
      appBar: widget.embedded
          ? null
          : AppBar(title: const Text('PO — Purchase Orders')),
      body: RefreshIndicator(
        onRefresh: erp.loadPos,
        child: Column(
          children: [
            Container(
              padding: const EdgeInsets.all(12),
              decoration: const BoxDecoration(
                color: AppColors.surface,
                border: Border(bottom: BorderSide(color: AppColors.border)),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  TextField(
                    onChanged: (v) => setState(() => _search = v),
                    decoration: const InputDecoration(
                      hintText: 'Search PO No., PR No., Vendor, IAAS2 Ref...',
                      prefixIcon: Icon(Icons.search, size: 18),
                    ),
                  ),
                  const SizedBox(height: 6),
                  Row(
                    children: [
                      const Icon(Icons.info_outline, size: 13, color: AppColors.textMuted),
                      const SizedBox(width: 5),
                      Expanded(
                        child: Text(
                          auth.permissions.canApprovePo
                              ? 'PO Approval authorized (${auth.user?.role}). Tap any Pending Approval PO to review, approve, or reject.'
                              : 'Read-only procurement progress view. PO approvals require PO Approver or Admin role.',
                          style: const TextStyle(fontSize: 11, color: AppColors.textMuted),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
            Expanded(
              child: filtered.isEmpty
                  ? const EmptyStateView(
                      icon: Icons.shopping_cart_outlined,
                      title: 'No Purchase Orders found',
                      subtitle: 'Approved PRs converted to Purchase Orders will appear here.',
                    )
                  : isTablet
                      ? SingleChildScrollView(
                          padding: const EdgeInsets.all(16),
                          child: EnterpriseDataTable(
                            columns: const [
                              DataColumn(label: Text('PO No.')),
                              DataColumn(label: Text('PR No.')),
                              DataColumn(label: Text('Vendor')),
                              DataColumn(label: Text('Ref / IAAS2')),
                              DataColumn(label: Text('Items'), numeric: true),
                              DataColumn(label: Text('Total Amount'), numeric: true),
                              DataColumn(label: Text('Status')),
                              DataColumn(label: Text('Stage')),
                            ],
                            rows: filtered.map((po) {
                              return DataRow(
                                onSelectChanged: (_) {
                                  Navigator.push(
                                    context,
                                    MaterialPageRoute(builder: (_) => PoDetailScreen(po: po)),
                                  );
                                },
                                cells: [
                                  DataCell(Text(
                                    po.poNo,
                                    style: const TextStyle(
                                      fontFamily: 'monospace',
                                      fontWeight: FontWeight.w800,
                                      color: AppColors.primaryBlueDark,
                                    ),
                                  )),
                                  DataCell(Text(po.prNo,
                                      style: const TextStyle(fontFamily: 'monospace'))),
                                  DataCell(Text(po.vendor,
                                      style: const TextStyle(fontWeight: FontWeight.w600))),
                                  DataCell(Text('${po.refDocNo} / ${po.iaas2RefNo}',
                                      style: const TextStyle(
                                          fontFamily: 'monospace', fontSize: 11.5))),
                                  DataCell(Text('${po.items.length}')),
                                  DataCell(Text(
                                    _currency.format(po.totalAmount),
                                    style: const TextStyle(fontWeight: FontWeight.w800),
                                  )),
                                  DataCell(StatusBadge(status: po.status, compact: true)),
                                  DataCell(ConstrainedBox(
                                    constraints: const BoxConstraints(maxWidth: 220),
                                    child: Text(
                                      getPoStageDescription(po.status),
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(
                                          fontSize: 11.5, color: AppColors.textMuted),
                                    ),
                                  )),
                                ],
                              );
                            }).toList(),
                          ),
                        )
                      : ListView.separated(
                      padding: const EdgeInsets.all(12),
                      itemCount: filtered.length,
                      separatorBuilder: (_, _) => const SizedBox(height: 8),
                      itemBuilder: (context, index) {
                        final po = filtered[index];
                        return InkWell(
                          onTap: () {
                            Navigator.push(
                              context,
                              MaterialPageRoute(builder: (_) => PoDetailScreen(po: po)),
                            );
                          },
                          borderRadius: BorderRadius.circular(8),
                          child: Container(
                            padding: const EdgeInsets.all(13),
                            decoration: BoxDecoration(
                              color: AppColors.surface,
                              border: Border.all(color: AppColors.border),
                              borderRadius: BorderRadius.circular(8),
                              boxShadow: AppColors.cardShadow,
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  children: [
                                    Expanded(
                                      child: Text(
                                        po.poNo,
                                        style: const TextStyle(
                                          fontFamily: 'monospace',
                                          fontWeight: FontWeight.w800,
                                          fontSize: 13.5,
                                          color: AppColors.primaryBlueDark,
                                        ),
                                      ),
                                    ),
                                    StatusBadge(status: po.status),
                                  ],
                                ),
                                const SizedBox(height: 4),
                                Text(
                                  po.vendor,
                                  style: const TextStyle(
                                    fontSize: 13,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                                const SizedBox(height: 4),
                                Text(
                                  'PR: ${po.prNo} • IAAS2: ${po.iaas2RefNo} • Ref: ${po.refDocNo}',
                                  style: const TextStyle(
                                    fontSize: 11.5,
                                    fontFamily: 'monospace',
                                    color: AppColors.textMuted,
                                  ),
                                ),
                                const SizedBox(height: 8),
                                Row(
                                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                  children: [
                                    Expanded(
                                      child: Text(
                                        getPoStageDescription(po.status),
                                        style: const TextStyle(
                                          fontSize: 11,
                                          fontWeight: FontWeight.w600,
                                          color: AppColors.textSecondary,
                                        ),
                                      ),
                                    ),
                                    Text(
                                      _currency.format(po.totalAmount),
                                      style: const TextStyle(
                                        fontSize: 13,
                                        fontWeight: FontWeight.w800,
                                        color: AppColors.textPrimary,
                                      ),
                                    ),
                                  ],
                                ),
                              ],
                            ),
                          ),
                        );
                      },
                    ),
            ),
          ],
        ),
      ),
    );
  }
}

class PoDetailScreen extends StatelessWidget {
  final PoRecord po;

  const PoDetailScreen({super.key, required this.po});

  Future<void> _confirmApprovePo(BuildContext context, PoRecord livePo) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('Approve ${livePo.poNo}?'),
        content: Text(
          'Confirm approval of ${livePo.poNo} for ${livePo.vendor}. Once approved, it will proceed to delivery & goods receiving.',
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
          ElevatedButton(
            style: ElevatedButton.styleFrom(backgroundColor: AppColors.success),
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Confirm Approve'),
          ),
        ],
      ),
    );
    if (confirmed != true || !context.mounted) return;
    final err = await context.read<ErpProvider>().approvePo(livePo.id);
    if (!context.mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(err ?? '${livePo.poNo} approved.'),
        backgroundColor: err != null ? AppColors.danger : AppColors.success,
      ),
    );
  }

  Future<void> _confirmRejectPo(BuildContext context, PoRecord livePo) async {
    final ctrl = TextEditingController();
    String? errText;
    final reason = await showDialog<String>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setStateDialog) => AlertDialog(
          title: Text('Reject ${livePo.poNo}'),
          content: TextField(
            controller: ctrl,
            maxLines: 3,
            autofocus: true,
            decoration: InputDecoration(
              labelText: 'Rejection Reason *',
              errorText: errText,
            ),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
            ElevatedButton(
              style: ElevatedButton.styleFrom(backgroundColor: AppColors.danger),
              onPressed: () {
                if (ctrl.text.trim().isEmpty) {
                  setStateDialog(() => errText = 'Rejection reason is required.');
                  return;
                }
                Navigator.pop(ctx, ctrl.text.trim());
              },
              child: const Text('Confirm Reject'),
            ),
          ],
        ),
      ),
    );
    if (reason == null || !context.mounted) return;
    final err = await context.read<ErpProvider>().rejectPo(livePo.id, reason);
    if (!context.mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(err ?? '${livePo.poNo} returned to Applicant.'),
        backgroundColor: err != null ? AppColors.danger : AppColors.orange,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();
    final erp = context.watch<ErpProvider>();
    final livePo = erp.pos.firstWhere((p) => p.id == po.id, orElse: () => po);
    final canActOnPo = auth.permissions.canApprovePo && livePo.status == 'Pending Approval';
    final currency = NumberFormat.currency(symbol: '₱', decimalDigits: 2);

    return Scaffold(
      backgroundColor: AppColors.canvas,
      appBar: AppBar(
        title: Text(livePo.poNo),
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: 12),
            child: Center(child: StatusBadge(status: livePo.status, compact: true)),
          ),
        ],
      ),
      bottomNavigationBar: canActOnPo
          ? SafeArea(
              top: false,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                decoration: const BoxDecoration(
                  color: AppColors.surface,
                  border: Border(top: BorderSide(color: AppColors.border)),
                ),
                child: Row(
                  children: [
                    Expanded(
                      child: OutlinedButton.icon(
                        style: OutlinedButton.styleFrom(
                          foregroundColor: AppColors.dangerText,
                          side: const BorderSide(color: AppColors.dangerBorder),
                        ),
                        onPressed: erp.isSubmitting
                            ? null
                            : () => _confirmRejectPo(context, livePo),
                        icon: const Icon(Icons.close, size: 18),
                        label: const Text('Reject PO'),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: ElevatedButton.icon(
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppColors.success,
                        ),
                        onPressed: erp.isSubmitting
                            ? null
                            : () => _confirmApprovePo(context, livePo),
                        icon: const Icon(Icons.check, size: 18),
                        label: const Text('Approve PO'),
                      ),
                    ),
                  ],
                ),
              ),
            )
          : null,
      body: ListView(
        padding: const EdgeInsets.all(12),
        children: [
          if (livePo.rejectionComments != null && livePo.rejectionComments!.isNotEmpty) ...[
            EnterpriseBanner(message: 'PO Rejection Comments: ${livePo.rejectionComments}'),
            const SizedBox(height: 10),
          ],
          EnterpriseCard(
            title: 'Purchase Order Summary',
            child: Column(
              children: [
                InfoRow(label: 'PO Number', value: livePo.poNo, mono: true),
                InfoRow(label: 'Linked PR Number', value: livePo.prNo, mono: true),
                InfoRow(label: 'Vendor', value: livePo.vendor),
                InfoRow(label: 'Reference Doc No.', value: livePo.refDocNo, mono: true),
                InfoRow(label: 'IAAS2 Reference', value: livePo.iaas2RefNo, mono: true),
                InfoRow(label: 'SP Name', value: livePo.spName ?? '—', mono: true),
                InfoRow(label: 'Applicant', value: livePo.applicant),
                InfoRow(label: 'PO Approver', value: livePo.approver),
                InfoRow(label: 'Created At', value: livePo.createdAt, mono: true),
                InfoRow(label: 'Stage', value: getPoStageDescription(livePo.status)),
                const Divider(height: 16),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Text(
                      'TOTAL ORDER AMOUNT',
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        color: AppColors.textSecondary,
                      ),
                    ),
                    Text(
                      currency.format(livePo.totalAmount),
                      style: const TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.w800,
                        color: AppColors.primaryBlueDark,
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          EnterpriseCard(
            title: 'Ordered Items (${livePo.items.length})',
            padding: EdgeInsets.zero,
            child: Column(
              children: livePo.items.map((item) {
                return Container(
                  padding: const EdgeInsets.all(12),
                  decoration: const BoxDecoration(
                    border: Border(bottom: BorderSide(color: AppColors.divider)),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              item.itemCode,
                              style: const TextStyle(
                                fontFamily: 'monospace',
                                fontWeight: FontWeight.w700,
                                fontSize: 12.5,
                              ),
                            ),
                          ),
                          Text(
                            currency.format(item.lineTotal),
                            style: const TextStyle(
                              fontWeight: FontWeight.w700,
                              fontSize: 12.5,
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 3),
                      Text(item.description, style: const TextStyle(fontSize: 12)),
                      const SizedBox(height: 6),
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Text(
                            'Qty: ${formatQty(item.poQty)} ${item.uom} @ ${currency.format(item.unitPrice)}',
                            style: const TextStyle(
                              fontSize: 11.5,
                              color: AppColors.textSecondary,
                            ),
                          ),
                          Text(
                            'Recv: ${formatQty(item.receivedQty)} / ${formatQty(item.poQty)}',
                            style: TextStyle(
                              fontSize: 11.5,
                              fontWeight: FontWeight.w700,
                              color: item.receivedQty >= item.poQty
                                  ? AppColors.success
                                  : AppColors.orange,
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                );
              }).toList(),
            ),
          ),
          const SizedBox(height: 12),
          EnterpriseCard(
            title: 'Attachments (${livePo.attachments.length})',
            child: livePo.attachments.isEmpty
                ? const Text(
                    'No attachments attached to this PO.',
                    style: TextStyle(fontSize: 12, color: AppColors.textMuted),
                  )
                : Column(
                    children: livePo.attachments.map((att) {
                      return ListTile(
                        dense: true,
                        contentPadding: EdgeInsets.zero,
                        leading: const Icon(Icons.description_outlined, color: AppColors.primaryBlue),
                        title: Text(att.name, style: const TextStyle(fontSize: 12.5)),
                        subtitle: Text('${att.type} • ${att.size}', style: const TextStyle(fontSize: 11)),
                        trailing: const Icon(Icons.visibility_outlined, size: 18),
                        onTap: () => showAttachmentViewerSheet(
                          context,
                          docNo: livePo.poNo,
                          attachments: livePo.attachments,
                        ),
                      );
                    }).toList(),
                  ),
          ),
        ],
      ),
    );
  }
}
