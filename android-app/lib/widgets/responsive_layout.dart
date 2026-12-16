import 'package:flutter/material.dart';
import '../core/theme/app_theme.dart';

/// Responsive breakpoint helpers for phone vs tablet layouts.
class Responsive {
  Responsive._();

  static const double tabletBreakpoint = 720;
  static const double wideTabletBreakpoint = 1024;

  static bool isTablet(BuildContext context) =>
      MediaQuery.sizeOf(context).width >= tabletBreakpoint;

  static bool isWideTablet(BuildContext context) =>
      MediaQuery.sizeOf(context).width >= wideTabletBreakpoint;
}

/// Full-width enterprise DataTable styled to match the Light / Indigo web grids.
class EnterpriseDataTable extends StatelessWidget {
  final List<DataColumn> columns;
  final List<DataRow> rows;
  final double columnSpacing;

  const EnterpriseDataTable({
    super.key,
    required this.columns,
    required this.rows,
    this.columnSpacing = 20,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: AppColors.surface,
        border: Border.all(color: AppColors.border),
        borderRadius: BorderRadius.circular(8),
        boxShadow: AppColors.cardShadow,
      ),
      clipBehavior: Clip.antiAlias,
      child: LayoutBuilder(
        builder: (context, constraints) {
          return SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: ConstrainedBox(
              constraints: BoxConstraints(minWidth: constraints.maxWidth),
              child: DataTable(
                showCheckboxColumn: false,
                headingRowHeight: 40,
                dataRowMinHeight: 44,
                dataRowMaxHeight: 62,
                horizontalMargin: 14,
                columnSpacing: columnSpacing,
                headingRowColor: const WidgetStatePropertyAll(AppColors.headerSurface),
                dividerThickness: 1,
                border: const TableBorder(
                  horizontalInside: BorderSide(color: AppColors.divider, width: 1),
                ),
                headingTextStyle: const TextStyle(
                  fontSize: 11.5,
                  fontWeight: FontWeight.w700,
                  color: AppColors.textPrimary,
                  letterSpacing: 0.2,
                ),
                dataTextStyle: const TextStyle(
                  fontSize: 12.5,
                  color: AppColors.textPrimary,
                ),
                columns: columns,
                rows: rows,
              ),
            ),
          );
        },
      ),
    );
  }
}
