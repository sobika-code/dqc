export interface BaseThemeColors {
  primary: string;
  primaryContainer: string;
  onPrimary: string;
  onPrimaryContainer: string;
  
  secondary: string;
  secondaryContainer: string;
  onSecondary: string;
  onSecondaryContainer: string;
  
  tertiary: string;
  tertiaryContainer: string;
  onTertiary: string;
  onTertiaryContainer: string;
  
  outline: string;
  outlineVariant: string;
}

export interface ThemeColors extends BaseThemeColors {
  surface: string;
  surfaceDim: string;
  surfaceBright: string;
  surfaceContainerLowest: string;
  surfaceContainerLow: string;
  surfaceContainer: string;
  surfaceContainerHigh: string;
  surfaceContainerHighest: string;
  
  onSurface: string;
  onSurfaceVariant: string;
}

export interface Palette {
  id: number;
  hex: string;
  name: string;
  lightColors: BaseThemeColors;
  darkColors: BaseThemeColors;
}

export const PALETTES: Palette[] = [
  {
    id: 0,
    hex: '#1e7d4b',
    name: 'Verdant Green',
    lightColors: {
      primary: '#1e7d4b',
      primaryContainer: '#2f9760',
      onPrimary: '#ffffff',
      onPrimaryContainer: '#eaf7ef',
      secondary: '#16302a',
      secondaryContainer: '#234739',
      onSecondary: '#ffffff',
      onSecondaryContainer: '#dcebe3',
      tertiary: '#0f766e',
      tertiaryContainer: '#14b8a6',
      onTertiary: '#ffffff',
      onTertiaryContainer: '#ecfdf7',
      outline: '#8fa096',
      outlineVariant: '#e1e5db',
    },
    darkColors: {
      primary: '#34d399',
      primaryContainer: '#15803d',
      onPrimary: '#04140c',
      onPrimaryContainer: '#bbf7d0',
      secondary: '#5eead4',
      secondaryContainer: '#115e4a',
      onSecondary: '#04140c',
      onSecondaryContainer: '#d1fae5',
      tertiary: '#2dd4bf',
      tertiaryContainer: '#0f766e',
      onTertiary: '#04140c',
      onTertiaryContainer: '#ccfbf1',
      outline: '#4b5f54',
      outlineVariant: '#2a3830',
    }
  },
  {
    id: 1,
    hex: '#9a4600',
    name: 'Terracotta Ochre',
    lightColors: {
      primary: '#9a4600',
      primaryContainer: '#fd8a3e',
      onPrimary: '#ffffff',
      onPrimaryContainer: '#ffe6d5',
      secondary: '#6c2f00',
      secondaryContainer: '#8b4513',
      onSecondary: '#ffffff',
      onSecondaryContainer: '#ffebd8',
      tertiary: '#005f83',
      tertiaryContainer: '#007fb1',
      onTertiary: '#ffffff',
      onTertiaryContainer: '#eef8ff',
      outline: '#a88f82',
      outlineVariant: '#ebd9d0',
    },
    darkColors: {
      primary: '#ffb68c',
      primaryContainer: '#562500',
      onPrimary: '#1c0c00',
      onPrimaryContainer: '#ffdbca',
      secondary: '#ffb698',
      secondaryContainer: '#542200',
      onSecondary: '#1c0c00',
      onSecondaryContainer: '#ffdcd1',
      tertiary: '#a5caff',
      tertiaryContainer: '#004269',
      onTertiary: '#00152b',
      onTertiaryContainer: '#d3e4ff',
      outline: '#aa8d7e',
      outlineVariant: '#56433a',
    }
  },
  {
    id: 2,
    hex: '#004662',
    name: 'Teal Steel Blue',
    lightColors: {
      primary: '#004662',
      primaryContainer: '#005f83',
      onPrimary: '#ffffff',
      onPrimaryContainer: '#c6e7ff',
      secondary: '#00677c',
      secondaryContainer: '#4f9fb0',
      onSecondary: '#ffffff',
      onSecondaryContainer: '#d4ecf0',
      tertiary: '#6c2f00',
      tertiaryContainer: '#8b4513',
      onTertiary: '#ffffff',
      onTertiaryContainer: '#ffe9dd',
      outline: '#7ca2b6',
      outlineVariant: '#c5d8e2',
    },
    darkColors: {
      primary: '#8bcdff',
      primaryContainer: '#004b6b',
      onPrimary: '#00192d',
      onPrimaryContainer: '#c6e7ff',
      secondary: '#82d3e9',
      secondaryContainer: '#004e5f',
      onSecondary: '#001a24',
      onSecondaryContainer: '#bfeeff',
      tertiary: '#ffb58d',
      tertiaryContainer: '#542200',
      onTertiary: '#1a0c00',
      onTertiaryContainer: '#ffd8c8',
      outline: '#8c9ea8',
      outlineVariant: '#404c54',
    }
  },
  {
    id: 3,
    hex: '#877369',
    name: 'Slate Earth',
    lightColors: {
      primary: '#877369',
      primaryContainer: '#a69186',
      onPrimary: '#ffffff',
      onPrimaryContainer: '#f5ebf2',
      secondary: '#554d48',
      secondaryContainer: '#726a63',
      onSecondary: '#ffffff',
      onSecondaryContainer: '#efebea',
      tertiary: '#004662',
      tertiaryContainer: '#005f83',
      onTertiary: '#ffffff',
      onTertiaryContainer: '#ebf2f5',
      outline: '#8c7d75',
      outlineVariant: '#d5cbc4',
    },
    darkColors: {
      primary: '#cec2bd',
      primaryContainer: '#4e413a',
      onPrimary: '#1a1410',
      onPrimaryContainer: '#ece2dc',
      secondary: '#bdb3ae',
      secondaryContainer: '#3d3834',
      onSecondary: '#161412',
      onSecondaryContainer: '#d9cfca',
      tertiary: '#8bcdff',
      tertiaryContainer: '#004b6b',
      onTertiary: '#00192d',
      onTertiaryContainer: '#c6e7ff',
      outline: '#9f8d84',
      outlineVariant: '#53433c',
    }
  },
  {
    id: 4,
    hex: '#6200ee',
    name: 'Vibrant Violet',
    lightColors: {
      primary: '#6200ee',
      primaryContainer: '#7f39fb',
      onPrimary: '#ffffff',
      onPrimaryContainer: '#f1e6ff',
      secondary: '#3700b3',
      secondaryContainer: '#bb86fc',
      onSecondary: '#ffffff',
      onSecondaryContainer: '#200063',
      tertiary: '#018786',
      tertiaryContainer: '#80cbc4',
      onTertiary: '#ffffff',
      onTertiaryContainer: '#002e2a',
      outline: '#9a8ca6',
      outlineVariant: '#e3dfeb',
    },
    darkColors: {
      primary: '#bb86fc',
      primaryContainer: '#3700b3',
      onPrimary: '#120038',
      onPrimaryContainer: '#eed9ff',
      secondary: '#daacff',
      secondaryContainer: '#4a008c',
      onSecondary: '#1e003c',
      onSecondaryContainer: '#f1d7ff',
      tertiary: '#03dac6',
      tertiaryContainer: '#005b53',
      onTertiary: '#000000',
      onTertiaryContainer: '#a6ffea',
      outline: '#a498b3',
      outlineVariant: '#463c52',
    }
  },
  {
    id: 5,
    hex: '#c2185b',
    name: 'Blush Pink',
    lightColors: {
      primary: '#c2185b',
      primaryContainer: '#e91e63',
      onPrimary: '#ffffff',
      onPrimaryContainer: '#ffebea',
      secondary: '#ad1457',
      secondaryContainer: '#f8bbd0',
      onSecondary: '#ffffff',
      onSecondaryContainer: '#45001f',
      tertiary: '#6a1b9a',
      tertiaryContainer: '#e1bee7',
      onTertiary: '#ffffff',
      onTertiaryContainer: '#2c0042',
      outline: '#ac989f',
      outlineVariant: '#ebdbe0',
    },
    darkColors: {
      primary: '#f48fb1',
      primaryContainer: '#880e4f',
      onPrimary: '#2d0016',
      onPrimaryContainer: '#ffdee7',
      secondary: '#ffb2cd',
      secondaryContainer: '#640030',
      onSecondary: '#310014',
      onSecondaryContainer: '#ffebf1',
      tertiary: '#e1bee7',
      tertiaryContainer: '#4a148c',
      onTertiary: '#120029',
      onTertiaryContainer: '#f3d9fa',
      outline: '#a4959a',
      outlineVariant: '#543f45',
    }
  },
  {
    id: 6,
    hex: '#0288d1',
    name: 'Light Blue',
    lightColors: {
      primary: '#0288d1',
      primaryContainer: '#03a9f4',
      onPrimary: '#ffffff',
      onPrimaryContainer: '#e1f5fe',
      secondary: '#01579b',
      secondaryContainer: '#b3e5fc',
      onSecondary: '#ffffff',
      onSecondaryContainer: '#001a33',
      tertiary: '#00838f',
      tertiaryContainer: '#b2ebf2',
      onTertiary: '#ffffff',
      onTertiaryContainer: '#00262b',
      outline: '#90a0a8',
      outlineVariant: '#dadded',
    },
    darkColors: {
      primary: '#81d4fa',
      primaryContainer: '#01579b',
      onPrimary: '#00264d',
      onPrimaryContainer: '#e1f5fe',
      secondary: '#4fc3f7',
      secondaryContainer: '#003366',
      onSecondary: '#001533',
      onSecondaryContainer: '#bdf1ff',
      tertiary: '#4dd0e1',
      tertiaryContainer: '#004d56',
      onTertiary: '#000000',
      onTertiaryContainer: '#b6f4ff',
      outline: '#99aab3',
      outlineVariant: '#46555c',
    }
  }
];

export const LIGHT_SURFACE: Omit<ThemeColors, keyof BaseThemeColors> = {
  surface: '#f7f8f4',
  surfaceDim: '#e7e9e2',
  surfaceBright: '#f7f8f4',
  surfaceContainerLowest: '#ffffff',
  surfaceContainerLow: '#f1f3ed',
  surfaceContainer: '#ecefe6',
  surfaceContainerHigh: '#e5e8de',
  surfaceContainerHighest: '#dee2d6',
  onSurface: '#12211a',
  onSurfaceVariant: '#5b6b60',
};

export const DARK_SURFACE: Omit<ThemeColors, keyof BaseThemeColors> = {
  surface: '#0f1a15',
  surfaceDim: '#0a120e',
  surfaceBright: '#1a2b23',
  surfaceContainerLowest: '#16241d',
  surfaceContainerLow: '#1c2e25',
  surfaceContainer: '#22352b',
  surfaceContainerHigh: '#283c31',
  surfaceContainerHighest: '#304539',
  onSurface: '#eaf3ec',
  onSurfaceVariant: '#a8bdb0',
};

export function getSavedPalette(): Palette {
  const savedId = localStorage.getItem('theme_palette');
  const palette = PALETTES.find(p => p.id === Number(savedId));
  return palette || PALETTES[0];
}

export function getSavedMode(): 'light' | 'dark' {
  const savedMode = localStorage.getItem('theme_mode');
  return (savedMode === 'dark') ? 'dark' : 'light';
}

export function applyTheme(palette: Palette, mode: 'light' | 'dark') {
  localStorage.setItem('theme_palette', String(palette.id));
  localStorage.setItem('theme_mode', mode);

  const docEl = document.documentElement;

  if (mode === 'dark') {
    docEl.classList.add('dark');
  } else {
    docEl.classList.remove('dark');
  }

  const baseColors = mode === 'dark' ? palette.darkColors : palette.lightColors;
  const surfaceColors = mode === 'dark' ? DARK_SURFACE : LIGHT_SURFACE;

  const keys = Object.keys(baseColors) as Array<keyof BaseThemeColors>;
  keys.forEach((key) => {
    const cssVarName = `--${key.replace(/([A-Z])/g, '-$1').toLowerCase()}`;
    docEl.style.setProperty(cssVarName, baseColors[key]);
  });

  const sKeys = Object.keys(surfaceColors) as Array<keyof typeof LIGHT_SURFACE>;
  sKeys.forEach((key) => {
    const cssVarName = `--${key.replace(/([A-Z])/g, '-$1').toLowerCase()}`;
    docEl.style.setProperty(cssVarName, surfaceColors[key]);
  });

  // Dispatch custom event for real-time synchronization across UI components
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('theme_changed', { detail: { palette, mode } }));
  }
}
