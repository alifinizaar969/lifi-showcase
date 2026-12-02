// Konfigurasi warna & font dari prototipe Li-Fi
module.exports = Object.assign({
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        stencil: ['Archivo', 'sans-serif'],
        kalcer: ['Kalcer', 'Archivo', 'sans-serif'],
        marker: ['Kalcer', 'cursive'],
        receipt: ['Special Elite', 'monospace'],
        sans: ['Archivo', 'sans-serif'],
      },
      colors: {
        aspal: {
          bg: '#121212',
          surface: '#1E1E1E',
          card: '#252525',
          paper: '#EAE6DF',
          border: '#333333'
        },
        beton: {
          bg: '#E5E2DC',
          surface: '#F5F3EF',
          card: '#FFFFFF',
          ink: '#111111',
          border: '#C7C3B8'
        },
        lakban: '#FFD800',
        lakbanDark: '#E5BF00',
        semprot: '#E5252A',
        stensil: '#00E676',
        rambu: '#FF5722'
      }
    }
  }
}, {
  content: ['./public/index.html', './public/app.js', './public/maskot.js'],
});
