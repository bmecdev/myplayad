// Aviso de girar a vertical SOLO cuando el jugador gana un premio y sostiene el celular en horizontal
function isRewardLandscapeMode() {
    if (window.screen && window.screen.orientation && typeof window.screen.orientation.type === 'string') {
        if (window.screen.orientation.type.startsWith('landscape')) return true;
        if (window.screen.orientation.type.startsWith('portrait')) return false;
    }
    if (typeof window.orientation === 'number') {
        if (window.orientation === 90 || window.orientation === -90) return true;
        if (window.orientation === 0 || window.orientation === 180) return false;
    }
    return window.innerWidth > window.innerHeight;
}

function enableRewardPortraitPrompt(rewardSectionEl, prizeTitle) {
    if (!rewardSectionEl) return;

    let overlay = document.getElementById('reward-rotate-prompt');
    if (!overlay) {
        if (!document.getElementById('reward-rotate-style')) {
            const st = document.createElement('style');
            st.id = 'reward-rotate-style';
            st.textContent = '@keyframes rewardPhoneTilt { 0%,100% { transform: rotate(-90deg); } 50% { transform: rotate(0deg); } }';
            document.head.appendChild(st);
        }
        overlay = document.createElement('div');
        overlay.id = 'reward-rotate-prompt';
        overlay.style.cssText = [
            'position: fixed',
            'inset: 0',
            'z-index: 99999',
            'background: rgba(6, 11, 8, 0.96)',
            'display: none',
            'flex-direction: column',
            'align-items: center',
            'justify-content: center',
            'text-align: center',
            'padding: 24px',
            'gap: 14px',
            'touch-action: none',
            'font-family: system-ui, -apple-system, sans-serif',
            'color: #eafff2'
        ].join(';');
        overlay.innerHTML =
            '<div style="font-size: 56px; line-height: 1; animation: rewardPhoneTilt 1.8s ease-in-out infinite;">📱</div>' +
            '<div style="font-size: 20px; font-weight: 900; color: #ffb703; letter-spacing: 0.5px;">🎁 ¡GANASTE UN PREMIO!</div>' +
            '<div id="reward-rotate-prize" style="font-size: 15px; font-weight: 700; color: #3dff8a;"></div>' +
            '<div style="font-size: 15px; color: #d1fae5; max-width: 340px; line-height: 1.4;">Gira tu celular a posición <strong>VERTICAL</strong> y reclama tu premio.</div>';
        document.body.appendChild(overlay);
    }

    const prizeEl = document.getElementById('reward-rotate-prize');
    if (prizeEl) prizeEl.textContent = prizeTitle || '';

    const syncPrompt = () => {
        const rewardVisible = rewardSectionEl.style.display !== 'none';
        if (rewardVisible && isRewardLandscapeMode()) {
            overlay.style.display = 'flex';
        } else {
            overlay.style.display = 'none';
        }
    };

    syncPrompt();
    if (!window.__rewardRotateBound) {
        window.__rewardRotateBound = true;
        window.addEventListener('orientationchange', () => setTimeout(syncPrompt, 120));
        window.addEventListener('resize', () => setTimeout(syncPrompt, 120));
        if (window.screen && window.screen.orientation && window.screen.orientation.addEventListener) {
            try { window.screen.orientation.addEventListener('change', () => setTimeout(syncPrompt, 100)); } catch (_) {}
        }
    }
}

/**
 * MyPlayAd - Módulo Unificado de Premios y Captación de Leads (Multi-tenant)
 * Se ejecuta automáticamente al finalizar la partida en el controlador móvil.
 */

let rewardCountdownInterval = null;

async function checkAndDisplayReward(finalScore, gameSlug = 'arcade') {
    const urlParams = new URLSearchParams(window.location.search);
    const screenId = urlParams.get('screenId');
    if (!screenId) return;

    const rewardSection = document.getElementById('reward-section');
    const rewardDescText = document.getElementById('reward-desc-text');
    const rewardClaimForm = document.getElementById('reward-claim-form');
    const rewardCodeBox = document.getElementById('reward-code-box');
    const rewardCodeValue = document.getElementById('reward-code-value');
    const rewardCountdown = document.getElementById('reward-countdown');
    const leadNameInput = document.getElementById('lead-name');

    if (!rewardSection || !rewardClaimForm) return;

    try {
        const isDev = typeof window !== 'undefined' && (
            window.location.hostname.includes('dev') || 
            window.location.hostname.includes('staging') ||
            window.location.hostname.includes('test')
        );
        const portalUrl = isDev ? 'https://dev-portal.myplayad.com' : 'https://portal.myplayad.com';

        const res = await fetch(`${portalUrl}/api/public/screens/${screenId}/current`);
        if (!res.ok) return;
        const data = await res.json();

        if (data.reward && data.reward.enabled && finalScore >= data.reward.minScore) {
            rewardSection.style.display = 'block';
            enableRewardPortraitPrompt(rewardSection, data.reward.title);
            rewardDescText.innerHTML = `Por alcanzar <strong>${finalScore} pts</strong> (mínimo ${data.reward.minScore} pts), ganaste: <br><span style="color: #ffb703; font-size: 16px;">${data.reward.title}</span>`;
            
            const currentNick = typeof nickname !== 'undefined' ? nickname : (urlParams.get('nick') || '');
            if (leadNameInput && currentNick && currentNick !== 'Player' && currentNick !== 'PILOT') {
                leadNameInput.value = currentNick;
            }

            // Manejar envío del formulario de reclamo
            rewardClaimForm.onsubmit = async (e) => {
                e.preventDefault();
                const submitBtn = document.getElementById('lead-submit-btn');
                const name = document.getElementById('lead-name').value.trim();
                const email = document.getElementById('lead-email').value.trim();
                const whatsapp = document.getElementById('lead-whatsapp').value.trim();
                const terms = document.getElementById('lead-terms').checked;

                if (!terms) {
                    alert('Debes aceptar los términos y tratamiento de datos para continuar.');
                    return;
                }

                if (submitBtn) {
                    submitBtn.disabled = true;
                    submitBtn.textContent = 'GENERANDO CÓDIGO...';
                }

                try {
                    const claimRes = await fetch(`${portalUrl}/api/rewards/claim`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            screenId,
                            gameSlug,
                            score: finalScore,
                            name,
                            email,
                            whatsapp,
                            termsAccepted: true
                        })
                    });

                    const claimData = await claimRes.json();
                    if (!claimRes.ok) {
                        alert(claimData.error || 'Error al reclamar el premio');
                        if (submitBtn) {
                            submitBtn.disabled = false;
                            submitBtn.textContent = 'OBTENER CÓDIGO DE RECLAMO';
                        }
                        return;
                    }

                    // Éxito: ocultar formulario y mostrar código con temporizador regresivo en vivo
                    if (document.activeElement && typeof document.activeElement.blur === 'function') { document.activeElement.blur(); }
                    window.scrollTo(0, 0);
                    rewardClaimForm.style.display = 'none';
                    rewardCodeBox.style.display = 'block';
                    rewardCodeValue.textContent = claimData.code;

                    const expiresAt = new Date(claimData.expiresAt).getTime();
                    if (rewardCountdownInterval) clearInterval(rewardCountdownInterval);

                    rewardCountdownInterval = setInterval(() => {
                        const now = Date.now();
                        const distance = expiresAt - now;

                        if (distance <= 0) {
                            clearInterval(rewardCountdownInterval);
                            rewardCountdown.textContent = 'EXPIRADO';
                            rewardCountdown.style.color = '#ff4d6d';
                        } else {
                            const minutes = Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60));
                            const seconds = Math.floor((distance % (1000 * 60)) / 1000);
                            rewardCountdown.textContent = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
                        }
                    }, 1000);

                } catch (err) {
                    console.error('Error reclamando premio:', err);
                    alert('Error de conexión al reclamar el premio');
                    if (submitBtn) {
                        submitBtn.disabled = false;
                        submitBtn.textContent = 'OBTENER CÓDIGO DE RECLAMO';
                    }
                }
            };
        }
    } catch (e) {
        console.warn('No se pudo verificar el premio:', e);
    }
}
