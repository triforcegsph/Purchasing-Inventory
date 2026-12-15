import 'package:flutter/material.dart';

/// Design tokens matching the Triforce Global Solutions Light / Indigo Web UI.
class AppColors {
  AppColors._();

  // Brand Indigo & Chrome (matching web header, context bar & drawer)
  static const Color indigo = Color(0xFF2C3E96);
  static const Color indigoDark = Color(0xFF23327A);
  static const Color indigoPill = Color(0xFF3B4FA8);

  // Kept semantic aliases for existing components
  static const Color masthead = indigo;
  static const Color mastheadBorder = indigoDark;
  static const Color sidebar = Color(0xFFFFFFFF);
  static const Color sidebarActive = Color(0xFFEFF6FF);
  static const Color sidebarDivider = Color(0xFFE2E8F0);
  static const Color darkInput = Color(0xFFF1F5F9);

  // Brand Blues (matching web --infor-blue #1976d2 / #1565c0)
  static const Color primaryBlue = Color(0xFF1976D2);
  static const Color primaryBlueDark = Color(0xFF1565C0);
  static const Color accentLightBlue = Color(0xFFBFDBFE);
  static const Color softBlueBg = Color(0xFFEFF6FF);
  static const Color softBlueBorder = Color(0xFFBFDBFE);
  static const Color paleBlueBg = Color(0xFFF8FAFF);
  static const Color deepBlueText = Color(0xFF1E3A8A);

  // Surfaces & Borders (matching web --infor-canvas #f5f7fb & #e2e8f0)
  static const Color canvas = Color(0xFFF5F7FB);
  static const Color surface = Color(0xFFFFFFFF);
  static const Color headerSurface = Color(0xFFF8FAFC);
  static const Color subtleSurface = Color(0xFFF8FAFC);
  static const Color border = Color(0xFFE2E8F0);
  static const Color cardBorder = Color(0xFFDCE2EC);
  static const Color inputBorder = Color(0xFFCBD5E1);
  static const Color divider = Color(0xFFEEF2F6);

  // Typography (Tailwind Slate scale from web)
  static const Color textPrimary = Color(0xFF1E293B);
  static const Color textSecondary = Color(0xFF475569);
  static const Color textMuted = Color(0xFF64748B);
  static const Color textHint = Color(0xFF94A3B8);

  // Semantic Status Colors (exact parity with web SharedUI.tsx)
  static const Color success = Color(0xFF137333);
  static const Color successBg = Color(0xFFE6F4EA);
  static const Color successBorder = Color(0xFFA8DAB5);

  static const Color warning = Color(0xFF8D6E00);
  static const Color warningBg = Color(0xFFFFF8E1);
  static const Color warningBorder = Color(0xFFFFE082);

  static const Color orange = Color(0xFFB06000);
  static const Color orangeBg = Color(0xFFFEF3E2);
  static const Color orangeBorder = Color(0xFFFDD69B);

  static const Color danger = Color(0xFFD5002B);
  static const Color dangerText = Color(0xFFC5221F);
  static const Color dangerBg = Color(0xFFFCE8E6);
  static const Color dangerBorder = Color(0xFFF6AEA9);

  static const Color draftBg = Color(0xFFF1F5F9);
  static const Color draftBorder = Color(0xFFCBD5E1);

  // Subtle modern web card elevation (0 1px 2px rgba(15, 23, 42, 0.04))
  static const List<BoxShadow> cardShadow = [
    BoxShadow(
      color: Color(0x0A0F172A),
      blurRadius: 4,
      offset: Offset(0, 1),
    ),
  ];
}

class AppTheme {
  static ThemeData get lightTheme {
    final colorScheme = ColorScheme.fromSeed(
      seedColor: AppColors.primaryBlue,
      brightness: Brightness.light,
      primary: AppColors.primaryBlue,
      onPrimary: Colors.white,
      secondary: AppColors.indigo,
      onSecondary: Colors.white,
      surface: AppColors.surface,
      onSurface: AppColors.textPrimary,
      error: AppColors.danger,
      onError: Colors.white,
    );

    return ThemeData(
      useMaterial3: true,
      colorScheme: colorScheme,
      scaffoldBackgroundColor: AppColors.canvas,
      appBarTheme: const AppBarTheme(
        backgroundColor: AppColors.indigo,
        foregroundColor: Colors.white,
        elevation: 0,
        surfaceTintColor: Colors.transparent,
        titleTextStyle: TextStyle(
          fontSize: 15,
          fontWeight: FontWeight.w700,
          color: Colors.white,
          letterSpacing: 0.2,
        ),
        iconTheme: IconThemeData(color: Colors.white, size: 22),
      ),
      cardTheme: CardThemeData(
        color: AppColors.surface,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(8),
          side: const BorderSide(color: AppColors.border, width: 1),
        ),
      ),
      dialogTheme: DialogThemeData(
        backgroundColor: AppColors.surface,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: AppColors.surface,
        isDense: true,
        contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 11),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(6),
          borderSide: const BorderSide(color: AppColors.inputBorder),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(6),
          borderSide: const BorderSide(color: AppColors.inputBorder),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(6),
          borderSide: const BorderSide(color: AppColors.primaryBlue, width: 1.5),
        ),
        errorBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(6),
          borderSide: const BorderSide(color: AppColors.danger),
        ),
        labelStyle: const TextStyle(fontSize: 12, color: AppColors.textSecondary),
        hintStyle: const TextStyle(fontSize: 13, color: AppColors.textHint),
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: AppColors.primaryBlue,
          foregroundColor: Colors.white,
          elevation: 0,
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(6)),
          textStyle: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          backgroundColor: AppColors.surface,
          foregroundColor: AppColors.textPrimary,
          side: const BorderSide(color: AppColors.inputBorder),
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(6)),
          textStyle: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          foregroundColor: AppColors.primaryBlue,
          textStyle: const TextStyle(fontWeight: FontWeight.w600),
        ),
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: AppColors.surface,
        indicatorColor: AppColors.softBlueBg,
        elevation: 0,
        surfaceTintColor: Colors.transparent,
        height: 64,
        labelTextStyle: WidgetStateProperty.resolveWith((states) {
          final selected = states.contains(WidgetState.selected);
          return TextStyle(
            fontSize: 11,
            fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
            color: selected ? AppColors.primaryBlue : AppColors.textMuted,
          );
        }),
        iconTheme: WidgetStateProperty.resolveWith((states) {
          final selected = states.contains(WidgetState.selected);
          return IconThemeData(
            size: 22,
            color: selected ? AppColors.primaryBlue : AppColors.textMuted,
          );
        }),
      ),
      dividerTheme: const DividerThemeData(
        color: AppColors.divider,
        thickness: 1,
        space: 1,
      ),
      snackBarTheme: SnackBarThemeData(
        behavior: SnackBarBehavior.floating,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
      ),
    );
  }
}
