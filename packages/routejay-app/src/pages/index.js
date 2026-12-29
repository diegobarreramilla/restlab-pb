import Routejay from './Routejay';
import GlobalStyle from '../globalStyles';
import '../i18n';
import Main from './Main';

export default function App() {
  return (
    <div>
      <main>
        <Main>
          <GlobalStyle />
          <Routejay />
        </Main>
      </main>
    </div>
  );
}
