import { createTheme } from '@mui/material';

// Colours sampled from the user's UI snapshot.
export const c = {
  page: '#1b1c1f',
  chip: '#101113',
  card: '#26272b',
  text: '#f2f2f3',
  muted: '#9a9ca3',
  line: '#34363b',
  avatar: '#ffffff',
  avatarText: '#1b1c1f',
  error: '#ff7b72',
  errorBg: '#3a2224',
  warnBg: '#3a2224',
};

export const theme = createTheme({
  palette: { mode: 'dark', background: { default: c.page, paper: c.card }, text: { primary: c.text, secondary: c.muted } },
  typography: { fontFamily: 'Inter, "Segoe UI", sans-serif', fontSize: 13 },
  shape: { borderRadius: 6 },
  components: {
    MuiButton: { styleOverrides: { root: { textTransform: 'none', fontWeight: 500, boxShadow: 'none' } } },
  },
});
