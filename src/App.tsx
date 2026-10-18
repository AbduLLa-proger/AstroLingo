import "./App.css";

export const App = () => {
  return (
    <main className="game">
      <header className="game__hud">
        <div>
          <span className="game__hud-label">Lives</span>
          <strong>❤️ ❤️ ❤️</strong>
        </div>

        <div className="game__score">
          <span className="game__hud-label">Score</span>
          <strong>0</strong>
        </div>

        <div>
          <span className="game__hud-label">Wave</span>
          <strong>1 / 10</strong>
        </div>
      </header>

      <section className="game__world">
        <div className="asteroid">
          <span>яблоко</span>
        </div>

        <div className="spaceship">▲</div>
      </section>

      <section className="translation">
        <label className="translation__label" htmlFor="translation">
          Translate to English
        </label>

        <div className="translation__controls">
          <input
            id="translation"
            className="translation__input"
            placeholder="Type translation..."
            autoComplete="off"
          />

          <button className="translation__button" type="button">
            Fire
          </button>
        </div>
      </section>
    </main>
  );
};
