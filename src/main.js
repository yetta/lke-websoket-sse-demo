import { createApp } from 'vue'
import './style.css'
import App from './App.vue'
import { ConfigProvider, NavBar, CellGroup, Field, Button, Icon, Cell } from 'vant';
import 'vant/lib/index.css';
import 'lke-component-vue3/style.css'

const app = createApp(App);
app.use(ConfigProvider);
app.use(NavBar);
app.use(CellGroup);
app.use(Cell);
app.use(Field);
app.use(Button);
app.use(Icon);
app.mount('#app');
