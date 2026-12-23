# 🛠️ Руководство по Реализации Аудита WrapGo

Этот документ содержит готовые код-примеры для каждого исправления.

---

## 🔴 Фаза 1: Критические Исправления

### 1.1 Исправление: Android Release Signing

**Текущий код (`android/app/build.gradle`):**
```gradle
signingConfigs {
    debug {
        storeFile file('debug.keystore')
        storePassword 'android'
        keyAlias 'androiddebugkey'
        keyPassword 'android'
    }
}
buildTypes {
    release {
        // ❌ ПРОБЛЕМА: Release подписывается debug ключом
        signingConfig signingConfigs.debug
    }
}
```

**Шаг 1: Создать Release Keystore**
```bash
# В папке android/app/ выполнить:
keytool -genkey -v -keystore wrapgo-release.keystore \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -alias wrapgo_key
```

**Шаг 2: Создать gradle.properties для хранения паролей**
```properties
# gradle.properties (В .gitignore! Никогда не коммитить!)
WRAPGO_KEYSTORE_PATH=../../credentials/wrapgo-release.keystore
WRAPGO_KEYSTORE_PASSWORD=your_password_here
WRAPGO_KEY_ALIAS=wrapgo_key
WRAPGO_KEY_PASSWORD=your_password_here
```

**Шаг 3: Обновить build.gradle**
```gradle
signingConfigs {
    debug {
        storeFile file('debug.keystore')
        storePassword 'android'
        keyAlias 'androiddebugkey'
        keyPassword 'android'
    }
    
    // ✅ НОВЫЙ Release Config
    release {
        keystore = file(project.properties.get("WRAPGO_KEYSTORE_PATH") ?: "debug.keystore")
        storePassword = project.properties.get("WRAPGO_KEYSTORE_PASSWORD")
        keyAlias = project.properties.get("WRAPGO_KEY_ALIAS")
        keyPassword = project.properties.get("WRAPGO_KEY_PASSWORD")
    }
}

buildTypes {
    release {
        // ✅ Release подписывается production ключом
        signingConfig signingConfigs.release
        shrinkResources true
        minifyEnabled true
        proguardFiles getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro"
    }
}
```

---

### 1.2 Исправление: Версии Android

**Текущий код:**
```gradle
android {
    defaultConfig {
        applicationId 'com.azngload.wrapgo_application'
        minSdkVersion rootProject.ext.minSdkVersion
        targetSdkVersion rootProject.ext.targetSdkVersion
        versionCode 1          // ❌ Неправильно
        versionName "1.0.2"    // ❌ Не совпадает с app.json (1.0.3)
    }
}
```

**Исправленный код:**
```gradle
def getVersionCode() {
    // Версия: 1.0.3 -> versionCode = 10003
    // Версия: 1.0.5 -> versionCode = 10005
    // Версия: 1.1.0 -> versionCode = 10100
    def major = 1
    def minor = 0
    def patch = 3
    return major * 10000 + minor * 100 + patch
}

android {
    defaultConfig {
        applicationId 'com.azngload.wrapgo_application'
        minSdkVersion rootProject.ext.minSdkVersion
        targetSdkVersion rootProject.ext.targetSdkVersion
        versionCode getVersionCode()   // ✅ 10003
        versionName "1.0.3"            // ✅ Совпадает с app.json
    }
}
```

**Или еще лучше (синхронизировать с app.json автоматически):**
```gradle
def getVersionFromAppJson() {
    def appJson = new File(projectDir, '../../app.json').text
    def json = new groovy.json.JsonSlurper().parseText(appJson)
    return json.expo.version
}

def versionString = getVersionFromAppJson()  // "1.0.3"
def (major, minor, patch) = versionString.split(/\./).collect { it.toInteger() }
def versionCode = major * 10000 + minor * 100 + patch

android {
    defaultConfig {
        versionCode versionCode
        versionName versionString
    }
}
```

---

### 1.3 Исправление: Platform-specific Код

**Текущий код (разбросан по файлам):**
```javascript
// DateInput.jsx
if (Platform.OS === 'android') {
    DateTimePickerAndroid.open({ ... });
    return;
}
// ... еще условия в других местах
```

**✅ Решение: Создать утилиты абстракции**

**`src/utils/platformAdapters.js` (НОВЫЙ ФАЙЛ):**
```javascript
import { Platform } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';

/**
 * Абстрактный интерфейс для работы с платформо-зависимым функционалом
 */

export const platformAdapters = {
  /**
   * Универсальный обработчик выбора даты
   */
  DatePickerHandler: class {
    constructor(onDateSelected) {
      this.onDateSelected = onDateSelected;
      this.isAndroid = Platform.OS === 'android';
      this.isIOS = Platform.OS === 'ios';
    }

    openPicker(initialDate, options = {}) {
      if (this.isAndroid) {
        return this.openAndroidPicker(initialDate, options);
      }
      if (this.isIOS) {
        return this.openIOSPicker(initialDate, options);
      }
    }

    openAndroidPicker(initialDate, options) {
      // Platform-specific Android логика
      return {
        type: 'modal',
        value: initialDate,
        mode: options.mode || 'date',
        display: 'default',
        maximumDate: options.maximumDate || new Date(),
        onChange: (event, date) => {
          if (event?.type === 'set' && date) {
            this.onDateSelected(date);
          }
        },
      };
    }

    openIOSPicker(initialDate, options) {
      // Platform-specific iOS логика
      return {
        type: 'inline',
        value: initialDate,
        mode: options.mode || 'date',
        display: 'spinner',
        onChange: (event, date) => {
          if (date) {
            this.onDateSelected(date);
          }
        },
      };
    }

    getPickerComponent() {
      return DateTimePicker;
    }
  },

  /**
   * Получить безопасное отступ для клавиатуры
   */
  getKeyboardOffset() {
    return Platform.OS === 'ios' ? 20 : 0;
  },

  /**
   * Получить конфиг для Picker компонента
   */
  getPickerConfig(mode = 'date') {
    if (Platform.OS === 'ios') {
      return {
        mode,
        display: 'spinner',
        textColor: '#000',
      };
    }
    return {
      mode,
      display: 'default',
    };
  },

  /**
   * Получить scope для location tracking
   */
  getLocationScope() {
    if (Platform.OS === 'ios') {
      return 'whenInUse'; // iOS: только при использовании приложения
    }
    return 'foregroundService'; // Android: foreground service
  },
};
```

**`src/hooks/usePlatformDatePicker.js` (НОВЫЙ ФАЙЛ):**
```javascript
import { useState, useCallback } from 'react';
import DateTimePickerAndroid from '@react-native-community/datetimepicker';
import { platformAdapters } from '../utils/platformAdapters';

export const usePlatformDatePicker = (onChange) => {
  const [selectedDate, setSelectedDate] = useState(null);
  const [showIOSPicker, setShowIOSPicker] = useState(false);

  const handleDateChange = useCallback((event, date) => {
    if (platformAdapters.DatePickerHandler.isAndroid) {
      if (event?.type === 'set' && date) {
        setSelectedDate(date);
        onChange?.(date);
      }
      return;
    }

    if (date) {
      setSelectedDate(date);
      onChange?.(date);
    }
  }, [onChange]);

  const openPicker = useCallback((initialDate) => {
    setSelectedDate(initialDate);

    if (platformAdapters.isAndroid) {
      DateTimePickerAndroid.open({
        value: initialDate,
        mode: 'date',
        display: 'default',
        maximumDate: new Date(),
        onChange: handleDateChange,
      });
      return;
    }

    setShowIOSPicker(true);
  }, [handleDateChange]);

  const closePicker = useCallback(() => {
    setShowIOSPicker(false);
  }, []);

  return {
    selectedDate,
    showIOSPicker,
    openPicker,
    closePicker,
    handleDateChange,
  };
};
```

**`src/components/ui/DateInput.jsx` (ОБНОВЛЕННЫЙ):**
```javascript
import React, { useState, useEffect } from 'react';
import { View, TouchableOpacity, Text, Platform } from 'react-native';
import DateTimePickerAndroid from '@react-native-community/datetimepicker';
import DateTimePicker from '@react-native-community/datetimepicker';
import { usePlatformDatePicker } from '../../hooks/usePlatformDatePicker';
import { THEME } from '../../theme';

export const DateInput = ({ value, onChange, label, ...props }) => {
  const { selectedDate, showIOSPicker, openPicker, handleDateChange } =
    usePlatformDatePicker(onChange);

  const handlePress = () => {
    const initialDate = value ? new Date(value) : new Date();
    openPicker(initialDate);
  };

  return (
    <View>
      {label && <Text>{label}</Text>}
      
      <TouchableOpacity
        onPress={handlePress}
        style={[styles.input, props.style]}
      >
        <Text>{selectedDate?.toLocaleDateString() || 'Select date'}</Text>
      </TouchableOpacity>

      {Platform.OS === 'ios' && showIOSPicker && (
        <DateTimePicker
          value={selectedDate || new Date()}
          mode="date"
          display="spinner"
          onChange={handleDateChange}
        />
      )}
    </View>
  );
};
```

---

## 🟠 Фаза 2: Серьезные Проблемы

### 2.1 Исправление: Theme System

**`src/theme/dimensions.js` (НОВЫЙ ФАЙЛ):**
```javascript
/**
 * Размеры компонентов (логически связанные с размерами экранов)
 * Соответствует Material Design guidelines для touch target size (48dp минимум)
 */

export const DIMENSIONS = {
  // Кнопки
  button: {
    small: 40,    // Вспомогательные кнопки, иконки
    medium: 48,   // Основные кнопки (Material Design minimum touch target)
    large: 56,    // На планшетах, больших экранах
    extraLarge: 64,
  },

  // Текстовые инпуты
  input: {
    compact: 40,
    default: 48,
    spacious: 56,
  },

  // Навигационные элементы
  statusBar: 52,
  topControl: 48,
  bottomTab: 56,

  // Иконки
  icon: {
    small: 16,
    medium: 24,
    large: 32,
    extraLarge: 48,
  },

  // Аватары
  avatar: {
    small: 32,
    medium: 48,
    large: 64,
    extraLarge: 96,
  },

  // Карточки минимальная высота
  card: {
    min: 60,
    medium: 100,
    large: 200,
  },
};
```

**`src/theme/spacing.js` (НОВЫЙ ФАЙЛ):**
```javascript
/**
 * Spacing Scale - 8px базовая единица
 * Соответствует Material Design system
 */

export const SPACING = {
  // Элементарные значения
  xs: 4,      // 0.5 × базовая единица
  sm: 8,      // 1 × базовая единица
  md: 12,     // 1.5 × базовая единица
  lg: 16,     // 2 × базовая единица
  xl: 20,     // 2.5 × базовая единица
  xxl: 24,    // 3 × базовая единица
  xxxl: 32,   // 4 × базовая единица
  huge: 48,   // 6 × базовая единица

  // Часто используемые комбинации
  section: 24,          // Отступ между секциями
  component: 16,        // Отступ между компонентами
  element: 8,           // Отступ между элементами внутри компонента

  // По направлениям (для удобства)
  horizontalDefault: 16,
  verticalDefault: 12,
};
```

**`src/theme/typography.js` (НОВЫЙ ФАЙЛ):**
```javascript
/**
 * Typography Scale - соответствует Material Design 3
 */

import { SPACING } from './spacing';

export const TYPOGRAPHY = {
  // Display - большие заголовки
  displayLarge: {
    fontSize: 57,
    fontWeight: '400',
    lineHeight: 64,
    letterSpacing: -0.25,
  },
  displayMedium: {
    fontSize: 45,
    fontWeight: '400',
    lineHeight: 52,
  },
  displaySmall: {
    fontSize: 36,
    fontWeight: '400',
    lineHeight: 44,
  },

  // Headline - заголовки секций
  headlineLarge: {
    fontSize: 32,
    fontWeight: '700',
    lineHeight: 40,
  },
  headlineMedium: {
    fontSize: 28,
    fontWeight: '700',
    lineHeight: 36,
  },
  headlineSmall: {
    fontSize: 24,
    fontWeight: '700',
    lineHeight: 32,
  },

  // Title - подзаголовки
  titleLarge: {
    fontSize: 22,
    fontWeight: '500',
    lineHeight: 28,
  },
  titleMedium: {
    fontSize: 16,
    fontWeight: '500',
    lineHeight: 24,
  },
  titleSmall: {
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 20,
  },

  // Body - основной текст
  bodyLarge: {
    fontSize: 16,
    fontWeight: '400',
    lineHeight: 24,
  },
  bodyMedium: {
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 20,
  },
  bodySmall: {
    fontSize: 12,
    fontWeight: '400',
    lineHeight: 16,
  },

  // Label - для кнопок, тегов
  labelLarge: {
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 20,
  },
  labelMedium: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 16,
  },
  labelSmall: {
    fontSize: 11,
    fontWeight: '500',
    lineHeight: 16,
  },

  // Caption - для подписей, подсказок
  caption: {
    fontSize: 12,
    fontWeight: '400',
    lineHeight: 16,
  },
  captionSmall: {
    fontSize: 10,
    fontWeight: '400',
    lineHeight: 14,
  },
};
```

**`src/theme/colors.js` (НОВЫЙ ФАЙЛ):**
```javascript
/**
 * Color Palette - Material Design 3 цвета
 */

export const COLORS = {
  // Основные цвета
  primary: '#007AFF',         // iOS Blue
  secondary: '#5AC8FA',
  tertiary: '#FF9500',

  // Semantic цвета
  success: '#34C759',
  danger: '#FF3B30',
  warning: '#FF9500',
  info: '#32B2F6',

  // Нейтральные цвета (текст, фон)
  text: {
    primary: '#000000',
    secondary: '#666666',
    tertiary: '#999999',
    disabled: '#CCCCCC',
    inverse: '#FFFFFF',
  },

  background: {
    primary: '#FFFFFF',
    secondary: '#F5F5F5',
    tertiary: '#EFEFEF',
  },

  border: {
    light: '#E0E0E0',
    medium: '#CCCCCC',
    dark: '#999999',
  },

  // Shadow
  shadow: 'rgba(0, 0, 0, 0.1)',
  shadowDark: 'rgba(0, 0, 0, 0.25)',
};
```

**`src/theme/borders.js` (НОВЫЙ ФАЙЛ):**
```javascript
/**
 * Border Radius - Material Design округления
 */

export const BORDER_RADIUS = {
  xs: 4,      // Маленькие элементы (chips, small buttons)
  sm: 8,      // Input fields, small cards
  md: 12,     // Medium компоненты (cards, dialogs)
  lg: 16,     // Large компоненты
  xl: 20,     // Extra large
  xxl: 28,    // Modal dialogs
  full: 999,  // Круг (для аватаров)
};
```

**`src/theme/index.js` (НОВЫЙ ФАЙЛ - Consolidated Theme):**
```javascript
/**
 * Centralized Theme Configuration
 * Единая точка для всех стилей приложения
 */

import { DIMENSIONS } from './dimensions';
import { SPACING } from './spacing';
import { TYPOGRAPHY } from './typography';
import { COLORS } from './colors';
import { BORDER_RADIUS } from './borders';

export const THEME = {
  dimensions: DIMENSIONS,
  spacing: SPACING,
  typography: TYPOGRAPHY,
  colors: COLORS,
  borderRadius: BORDER_RADIUS,
};

// Для удобства - прямой импорт
export { DIMENSIONS, SPACING, TYPOGRAPHY, COLORS, BORDER_RADIUS };
```

---

### 2.2 Исправление: Responsive Design

**`src/utils/responsive.js` (НОВЫЙ ФАЙЛ):**
```javascript
/**
 * Responsive utilities для адаптирования к разным размерам экранов
 */

import { useWindowDimensions } from 'react-native';

export const useResponsive = () => {
  const { width, height } = useWindowDimensions();

  return {
    // Размер экрана
    screenWidth: width,
    screenHeight: height,
    isLandscape: width > height,
    isPortrait: width < height,

    // Категории устройств (Material Design breakpoints)
    isSmallPhone: width < 400,     // iPhone SE, 5S
    isPhone: width < 600,           // Телефоны (всё до планшета)
    isTablet: width >= 600,         // iPad, Galaxy Tab
    isLargeTablet: width >= 900,    // iPad Pro

    // Определение платформы по размеру
    getSpacingMultiplier: () => {
      if (width < 400) return 0.8;    // Маленький телефон
      if (width < 600) return 1;      // Нормальный телефон
      if (width < 900) return 1.2;    // Планшет
      return 1.5;                     // Большой планшет
    },

    // Максимальная ширина контента
    getMaxContentWidth: () => {
      if (width < 600) return width - 32;  // 16px padd с каждой стороны
      if (width < 900) return 600;
      return 800;
    },

    // Количество колонок в grid
    getColumns: () => {
      if (width < 600) return 1;
      if (width < 900) return 2;
      return 3;
    },
  };
};

// Для использования в компонентах без hooks (не рекомендуется)
export const getResponsiveSize = (width) => {
  if (width < 400) return 'sm';
  if (width < 600) return 'md';
  if (width < 900) return 'lg';
  return 'xl';
};
```

**Пример использования в компоненте:**
```javascript
import { useResponsive } from '../utils/responsive';
import { SPACING, DIMENSIONS } from '../theme';

export const Home = () => {
  const { isTablet, getSpacingMultiplier, screenWidth } = useResponsive();

  const paddingHorizontal =
    SPACING.lg * getSpacingMultiplier();

  const buttonHeight = isTablet
    ? DIMENSIONS.button.large
    : DIMENSIONS.button.medium;

  return (
    <View style={{ flex: 1, paddingHorizontal }}>
      <TouchableOpacity
        style={{ height: buttonHeight }}
      >
        <Text>Button</Text>
      </TouchableOpacity>
    </View>
  );
};
```

---

### 2.3 Исправление: Замена Hardcoded Значений

**БЫЛО (❌ Неправильно):**
```javascript
// DateInput.jsx
const styles = {
  container: {
    height: 50,
    paddingHorizontal: 15,
    marginBottom: 20,
    borderRadius: 8,
    fontSize: 16,
  },
};
```

**СТАЛО (✅ Правильно):**
```javascript
// DateInput.jsx
import { DIMENSIONS, SPACING, TYPOGRAPHY, BORDER_RADIUS } from '../theme';
import { StyleSheet } from 'react-native';

const styles = StyleSheet.create({
  container: {
    height: DIMENSIONS.input.default,
    paddingHorizontal: SPACING.lg,
    marginBottom: SPACING.xl,
    borderRadius: BORDER_RADIUS.sm,
  },
  label: TYPOGRAPHY.labelMedium,
  value: TYPOGRAPHY.bodyMedium,
});
```

---

## 🟡 Фаза 3: Важные Улучшения

### 3.1 Исправление: Inline Styles → StyleSheet

**БЫЛО (❌):**
```javascript
export const Home = () => {
  return (
    <View style={{ flex: 1, padding: 15, marginBottom: 20 }}>
      <Text style={{ fontSize: 16, fontWeight: '600' }}>Hello</Text>
      <TouchableOpacity
        style={{
          height: 50,
          backgroundColor: '#007AFF',
          borderRadius: 8,
          justifyContent: 'center',
        }}
      >
        <Text style={{ color: '#fff', fontSize: 14 }}>Press</Text>
      </TouchableOpacity>
    </View>
  );
};
```

**СТАЛО (✅):**
```javascript
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { SPACING, DIMENSIONS, TYPOGRAPHY, COLORS, BORDER_RADIUS } from '../theme';

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: SPACING.lg,
    marginBottom: SPACING.xl,
  },
  title: TYPOGRAPHY.titleMedium,
  button: {
    height: DIMENSIONS.button.medium,
    backgroundColor: COLORS.primary,
    borderRadius: BORDER_RADIUS.sm,
    justifyContent: 'center',
    alignItems: 'center',
  },
  buttonText: {
    color: COLORS.text.inverse,
    ...TYPOGRAPHY.labelMedium,
  },
});

export const Home = () => {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Hello</Text>
      <TouchableOpacity style={styles.button}>
        <Text style={styles.buttonText}>Press</Text>
      </TouchableOpacity>
    </View>
  );
};
```

---

### 3.2 Исправление: Bundle Optimization

**`android/app/build.gradle` (ОБНОВЛЕННЫЙ):**
```gradle
android {
  bundle {
    // Включить ABI splits (x86, x86_64, armeabi-v7a, arm64-v8a)
    abi {
      enableSplit = true
    }
    // Включить density splits (hdpi, xhdpi, xxhdpi, etc)
    density {
      enableSplit = true
    }
    // Включить language splits
    language {
      enableSplit = true
    }
  }

  buildTypes {
    release {
      // ... остальное
      
      // Дополнительно для продакшена
      minifyEnabled true
      shrinkResources true
      proguardFiles getDefaultProguardFile('proguard-android-optimize.txt'), 'proguard-rules.pro'
    }
  }
}
```

---

## ✅ Чеклист Реализации

### Фаза 1
- [ ] Создать production keystore
- [ ] Обновить build.gradle с release signingConfig
- [ ] Синхронизировать версии
- [ ] Создать platformAdapters.js
- [ ] Создать usePlatformDatePicker.js
- [ ] Обновить DateInput.jsx
- [ ] Тестировать на Android и iOS

### Фаза 2
- [ ] Создать theme/ папку с 5 файлами
- [ ] Создать responsive.js утилиту
- [ ] Обновить все компоненты UI
- [ ] Обновить все экраны
- [ ] Тестировать на разных размерах экранов

### Фаза 3
- [ ] Заменить все inline styles на StyleSheet
- [ ] Обновить build.gradle для bundle splits
- [ ] Финальное тестирование
- [ ] Code review
- [ ] Создать PR и merge

---

## 📚 Дополнительные Ссылки

- [React Native StyleSheet docs](https://reactnative.dev/docs/stylesheet)
- [Material Design 3 System](https://m3.material.io/)
- [Android App Bundle Guide](https://developer.android.com/guide/app-bundle)
- [React Native Platform docs](https://reactnative.dev/docs/platform-specific-code)

