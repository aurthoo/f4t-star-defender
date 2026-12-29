import StarDefender from "./components/StarDefender";
import { useMultiplayerRoom } from "./multiplayer/useMultiplayerRoom";
import "./App.css";

function App() {
  const room = useMultiplayerRoom();

  return (
    <>
      <main>
        <StarDefender room={room} />
      </main>
      <div className="footer">Made by Aurtho · v1.1.0</div>
    </>
  );
}

export default App;