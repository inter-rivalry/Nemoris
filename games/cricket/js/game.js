
export function updateGame(delta, scene, camera, gameState) {
    if (window.cricketInput) {
        window.cricketInput.update(delta);
    }
}
