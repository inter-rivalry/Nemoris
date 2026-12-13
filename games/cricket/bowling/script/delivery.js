
export function setupBowling(ball, gameState) {

    let deliveryReady = true;

    window.addEventListener('keydown', event => {

        if (event.code !== 'KeyB' || event.repeat) return;

        if (!gameState.started || gameState.paused) return;

        if (!deliveryReady || ball.active) return;

        ball.deliver({
            speed: 24,
            lateral: 0
        });

        deliveryReady = false;

        document.getElementById('game-status').textContent =
            'BOWLING — DELIVERY RELEASED';

        setTimeout(() => {
            deliveryReady = true;
        }, 700);
    });

    console.log('PROJECT CRICKET: Bowling controls loaded.');
}
