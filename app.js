// Ana Uygulama JavaScript Kodu

let currentRemoteId = null;
let currentRemoteName = null;
let buttons = {};
let currentUser = null;

// Sayfa yüklendiğinde
document.addEventListener('DOMContentLoaded', function() {
    // Auth state listener - Opsiyonel (Database Rules açık olduğu için)
    auth.onAuthStateChanged((user) => {
        if (user) {
            currentUser = user;
            document.getElementById('userEmail').textContent = user.email;
            document.getElementById('authModal').classList.add('hidden');
            document.getElementById('mainApp').classList.remove('hidden');
            document.getElementById('loginBtn').classList.add('hidden');
            document.getElementById('logoutBtn').classList.remove('hidden');
            initializeApp();
        } else {
            // Giriş yapmadan da kullanılabilir (Database Rules açık olduğu için)
            currentUser = null;
            document.getElementById('authModal').classList.add('hidden');
            document.getElementById('mainApp').classList.remove('hidden');
            document.getElementById('userEmail').textContent = 'Misafir';
            document.getElementById('loginBtn').classList.remove('hidden');
            document.getElementById('logoutBtn').classList.add('hidden');
            initializeApp();
        }
    });
});

// Auth Functions
function showRegister() {
    document.getElementById('loginForm').classList.add('hidden');
    document.getElementById('registerForm').classList.remove('hidden');
    document.getElementById('authError').classList.add('hidden');
}

function showLogin() {
    document.getElementById('registerForm').classList.add('hidden');
    document.getElementById('loginForm').classList.remove('hidden');
    document.getElementById('authError').classList.add('hidden');
}

function handleLogin() {
    const email = document.getElementById('loginEmail').value;
    const password = document.getElementById('loginPassword').value;
    const errorDiv = document.getElementById('authError');
    
    if (!email || !password) {
        errorDiv.textContent = 'Lütfen tüm alanları doldurun';
        errorDiv.classList.remove('hidden');
        return;
    }
    
    auth.signInWithEmailAndPassword(email, password)
        .then(() => {
            errorDiv.classList.add('hidden');
            document.getElementById('authModal').classList.add('hidden');
        })
        .catch((error) => {
            errorDiv.textContent = error.message === 'auth/user-not-found' ? 'Kullanıcı bulunamadı' :
                                  error.message === 'auth/wrong-password' ? 'Şifre yanlış' :
                                  error.message === 'auth/invalid-email' ? 'Geçersiz e-posta' :
                                  'Giriş başarısız: ' + error.message;
            errorDiv.classList.remove('hidden');
        });
}

function handleRegister() {
    const email = document.getElementById('registerEmail').value;
    const password = document.getElementById('registerPassword').value;
    const passwordConfirm = document.getElementById('registerPasswordConfirm').value;
    const errorDiv = document.getElementById('authError');
    
    if (!email || !password || !passwordConfirm) {
        errorDiv.textContent = 'Lütfen tüm alanları doldurun';
        errorDiv.classList.remove('hidden');
        return;
    }
    
    if (password !== passwordConfirm) {
        errorDiv.textContent = 'Şifreler eşleşmiyor';
        errorDiv.classList.remove('hidden');
        return;
    }
    
    if (password.length < 6) {
        errorDiv.textContent = 'Şifre en az 6 karakter olmalıdır';
        errorDiv.classList.remove('hidden');
        return;
    }
    
    auth.createUserWithEmailAndPassword(email, password)
        .then(() => {
            errorDiv.classList.add('hidden');
            document.getElementById('authModal').classList.add('hidden');
        })
        .catch((error) => {
            errorDiv.textContent = error.message === 'auth/email-already-in-use' ? 'Bu e-posta zaten kullanılıyor' :
                                  error.message === 'auth/invalid-email' ? 'Geçersiz e-posta' :
                                  error.message === 'auth/weak-password' ? 'Şifre çok zayıf' :
                                  'Kayıt başarısız: ' + error.message;
            errorDiv.classList.remove('hidden');
        });
}

function showAuthModal() {
    document.getElementById('authModal').classList.remove('hidden');
    showLogin();
}

function handleLogout() {
    auth.signOut().then(() => {
        currentUser = null;
        currentRemoteId = null;
        document.getElementById('userEmail').textContent = 'Misafir';
        document.getElementById('loginBtn').classList.remove('hidden');
        document.getElementById('logoutBtn').classList.add('hidden');
    });
}

// App Initialization
function initializeApp() {
    checkConnection();
    loadRemotes();
    setupStatusListener();
}

// Bağlantı kontrolü - Firebase bağlantısını kontrol et
function checkConnection() {
    const statusDot = document.getElementById('statusDot');
    const statusText = document.getElementById('statusText');
    
    // Firebase'in kendi bağlantı durumu
    database.ref('.info/connected').on('value', (snapshot) => {
        if (snapshot.val() === true) {
            statusDot.classList.remove('bg-red-500');
            statusDot.classList.add('bg-green-500');
            statusText.textContent = 'Firebase Bağlı';
        } else {
            statusDot.classList.remove('bg-green-500');
            statusDot.classList.add('bg-red-500');
            statusText.textContent = 'Bağlantı yok';
        }
    });
}

// Durum dinleyicisi - learnRequests durumunu izle
function setupStatusListener() {
    const statusDot = document.getElementById('statusDot');
    const statusText = document.getElementById('statusText');
    
    // Öğrenme isteği durumunu dinle
    database.ref('/learnRequests/' + DEVICE_ID).on('value', (snapshot) => {
        const data = snapshot.val();
        if (data && data.handled === false) {
            statusText.textContent = 'Sinyal bekleniyor...';
            statusDot.classList.add('animate-pulse');
            statusDot.classList.remove('bg-red-500');
            statusDot.classList.add('bg-yellow-500');
        } else if (data && data.handled === true && data.success === true) {
            statusText.textContent = 'Kayıt başarılı!';
            statusDot.classList.remove('animate-pulse', 'bg-yellow-500', 'bg-red-500');
            statusDot.classList.add('bg-green-500');
        }
    });
    
    // Komut durumunu dinle
    database.ref('/commands/' + DEVICE_ID).on('value', (snapshot) => {
        const data = snapshot.val();
        if (data && data.executed === false) {
            statusText.textContent = 'Komut gönderiliyor...';
        } else if (data && data.executed === true) {
            statusText.textContent = 'Komut gönderildi!';
            setTimeout(() => {
                statusText.textContent = 'Firebase Bağlı';
            }, 2000);
        }
    });
}

// Kumandaları yükle
function loadRemotes() {
    const select = document.getElementById('remoteSelect');
    
    database.ref('/remotes').on('value', (snapshot) => {
        const remotes = snapshot.val() || {};
        select.innerHTML = '<option value="">Kumanda seçin...</option>';
        
        for (const [id, data] of Object.entries(remotes)) {
            const name = data.name || id;
            const option = document.createElement('option');
            option.value = id;
            option.textContent = name;
            select.appendChild(option);
        }
    });
    
    select.addEventListener('change', function() {
        const remoteId = this.value;
        if (remoteId) {
            currentRemoteId = remoteId;
            database.ref('/remotes/' + remoteId + '/name').once('value', (snapshot) => {
                currentRemoteName = snapshot.val() || remoteId;
                loadButtons(remoteId);
                document.getElementById('buttonSection').classList.remove('hidden');
                document.getElementById('remoteSection').classList.remove('hidden');
            });
        } else {
            currentRemoteId = null;
            document.getElementById('buttonSection').classList.add('hidden');
            document.getElementById('remoteSection').classList.add('hidden');
        }
    });
}

// Tuşları yükle
function loadButtons(remoteId) {
    const buttonGrid = document.getElementById('buttonGrid');
    const remoteDisplay = document.getElementById('remoteDisplay');
    
    database.ref('/remotes/' + remoteId + '/buttons').on('value', (snapshot) => {
        const buttonsData = snapshot.val() || {};
        buttons = buttonsData;
        
        // Button Grid
        buttonGrid.innerHTML = '';
        for (const [buttonName, buttonData] of Object.entries(buttonsData)) {
            // Arduino raw dizisi veya value kaydediyor (signal.rawLen değil)
            const hasSignal = (buttonData.raw && buttonData.raw.length > 0) || buttonData.value;
            const buttonItem = document.createElement('div');
            buttonItem.className = `p-4 rounded-lg border-2 cursor-pointer transition transform hover:scale-105 ${
                hasSignal ? 'border-green-500 bg-green-50' : 'border-gray-300 bg-gray-50'
            }`;
            buttonItem.innerHTML = `
                <div class="font-semibold text-gray-800 mb-1">${buttonName}</div>
                <div class="text-xs ${hasSignal ? 'text-green-600' : 'text-red-600'}">
                    ${hasSignal ? '✅ Kaydedildi' : '❌ Kayıt yok'}
                </div>
                <button onclick="event.stopPropagation(); deleteButton('${buttonName}')" 
                        class="mt-2 text-red-500 hover:text-red-700 text-sm">Sil</button>
            `;
            buttonItem.onclick = (e) => {
                e.stopPropagation();
                if (!hasSignal) {
                    if (confirm(`"${buttonName}" tuşunu kaydetmek istiyor musunuz?`)) {
                        startLearningForButton(buttonName);
                    }
                }
            };
            buttonGrid.appendChild(buttonItem);
        }
        
        // Remote Display - Kumanda görseli
        renderRemoteControl(buttonsData, remoteDisplay);
    });
}

// Kumanda görseli oluştur
function renderRemoteControl(buttonsData, container) {
    container.innerHTML = '';
    
    // Sadece kaydedilmiş tuşları al (Arduino raw veya value kaydediyor)
    const savedButtons = Object.entries(buttonsData).filter(([name, data]) => 
        (data.raw && data.raw.length > 0) || data.value
    );
    
    if (savedButtons.length === 0) {
        container.innerHTML = '<p class="text-gray-400 text-center">Henüz tuş kaydedilmedi</p>';
        return;
    }
    
    // Kumanda gövdesi
    const remoteBody = document.createElement('div');
    remoteBody.className = 'relative w-full max-w-sm mx-auto bg-gradient-to-br from-gray-700 to-gray-900 rounded-3xl p-8 shadow-2xl';
    
    // Kumanda ekranı (üst kısım)
    const screen = document.createElement('div');
    screen.className = 'bg-black rounded-lg p-4 mb-6 text-center';
    screen.innerHTML = `
        <div class="text-green-400 text-sm font-mono">IR CONTROL</div>
        <div class="text-white text-xs mt-1">${currentRemoteName || 'Remote'}</div>
    `;
    remoteBody.appendChild(screen);
    
    // Tuşlar grid
    const buttonsGrid = document.createElement('div');
    buttonsGrid.className = 'grid grid-cols-3 gap-3';
    
    savedButtons.forEach(([buttonName, buttonData]) => {
        const button = document.createElement('button');
        button.className = 'bg-gray-600 hover:bg-gray-500 text-white font-semibold py-4 px-2 rounded-lg transition transform hover:scale-105 active:scale-95 shadow-lg text-sm';
        button.textContent = buttonName;
        button.onclick = () => sendSignal(buttonName);
        buttonsGrid.appendChild(button);
    });
    
    remoteBody.appendChild(buttonsGrid);
    
    // Alt kısım (Power butonu genelde büyük)
    const powerButton = savedButtons.find(([name]) => name.toLowerCase().includes('power'));
    if (powerButton) {
        const powerBtn = document.createElement('button');
        powerBtn.className = 'mt-4 w-full bg-red-600 hover:bg-red-500 text-white font-bold py-4 rounded-lg transition transform hover:scale-105 active:scale-95 shadow-lg';
        powerBtn.textContent = 'POWER';
        powerBtn.onclick = () => sendSignal(powerButton[0]);
        remoteBody.appendChild(powerBtn);
    }
    
    container.appendChild(remoteBody);
}

// Yeni kumanda dialog
function showNewRemoteDialog() {
    document.getElementById('newRemoteDialog').classList.remove('hidden');
    document.getElementById('newRemoteName').value = '';
    document.getElementById('newRemoteId').value = '';
}

function closeNewRemoteDialog() {
    document.getElementById('newRemoteDialog').classList.add('hidden');
}

function createNewRemote() {
    const name = document.getElementById('newRemoteName').value.trim();
    const id = document.getElementById('newRemoteId').value.trim();
    
    if (!name || !id) {
        alert('Lütfen kumanda adı ve ID girin!');
        return;
    }
    
    const cleanId = id.replace(/[^a-zA-Z0-9_]/g, '_').toLowerCase();
    
    if (cleanId.length === 0) {
        alert('Geçerli bir kumanda ID girin!');
        return;
    }
    
    database.ref('/remotes/' + cleanId).once('value')
        .then((snapshot) => {
            if (snapshot.exists()) {
                if (!confirm('Bu ID ile bir kumanda zaten var. Üzerine yazmak istiyor musunuz?')) {
                    return;
                }
            }
            return database.ref('/remotes/' + cleanId + '/name').set(name);
        })
        .then(() => {
            alert('✅ Kumanda oluşturuldu!');
            closeNewRemoteDialog();
            setTimeout(() => {
                document.getElementById('remoteSelect').value = cleanId;
                document.getElementById('remoteSelect').dispatchEvent(new Event('change'));
            }, 100);
        })
        .catch((error) => {
            alert('❌ Hata: ' + (error.message || 'Bilinmeyen hata'));
        });
}

// Yeni tuş dialog
function showAddButtonDialog() {
    if (!currentRemoteId) {
        alert('Önce bir kumanda seçin!');
        return;
    }
    document.getElementById('newButtonDialog').classList.remove('hidden');
    document.getElementById('newButtonName').value = '';
    document.getElementById('learningStatus').classList.add('hidden');
}

function closeNewButtonDialog() {
    document.getElementById('newButtonDialog').classList.add('hidden');
    document.getElementById('learningStatus').classList.add('hidden');
}

function startLearning() {
    const buttonName = document.getElementById('newButtonName').value.trim();
    
    if (!buttonName) {
        alert('Lütfen tuş adı girin!');
        return;
    }
    
    if (!currentRemoteId) {
        alert('Önce bir kumanda seçin!');
        return;
    }
    
    startLearningForButton(buttonName);
    closeNewButtonDialog();
}

function startLearningForButton(buttonName) {
    if (!currentRemoteId) {
        alert('Önce bir kumanda seçin!');
        return;
    }
    
    // Arduino /learnRequests/{deviceId} path'ini dinliyor
    // Bu path'e öğrenme isteği yazıyoruz
    const learnRequestRef = database.ref('/learnRequests/' + DEVICE_ID);
    
    const learnRequest = {
        remoteId: currentRemoteId,
        button: buttonName,
        handled: false,
        handledAt: 0,
        success: false
    };
    
    learnRequestRef.set(learnRequest)
        .then(() => {
            // Progress bar
            const progressBar = document.getElementById('progressFill');
            if (progressBar) {
                progressBar.style.width = '0%';
                setTimeout(() => {
                    progressBar.style.width = '100%';
                }, 10);
            }
            
            alert(`📡 "${buttonName}" tuşunu kaydetmek için fiziksel kumandanızın tuşuna basın (15 saniye)`);
            
            // Arduino handled=true ve success=true yaptığında kontrol et
            let listenerActive = true;
            
            const listener = learnRequestRef.on('value', (snapshot) => {
                if (!listenerActive) return;
                
                const data = snapshot.val();
                if (data && data.handled === true) {
                    if (data.success === true) {
                        alert('✅ Tuş başarıyla kaydedildi!');
                    } else {
                        alert('❌ Kayıt başarısız! Sinyal alınamadı, tekrar deneyin.');
                    }
                    learnRequestRef.off('value', listener);
                    listenerActive = false;
                }
            });
            
            // 17 saniye sonra listener'ı kapat
            setTimeout(() => {
                if (listenerActive) {
                    learnRequestRef.off('value', listener);
                    listenerActive = false;
                }
            }, 17000);
        })
        .catch((error) => {
            alert('❌ Hata: ' + error.message);
        });
}

// Sinyal gönder
function sendSignal(buttonName) {
    if (!currentRemoteId) {
        alert('Önce bir kumanda seçin!');
        return;
    }
    
    // Arduino'nun kaydettiği yapıyı kontrol et: /remotes/{remoteId}/buttons/{button}
    // Arduino raw, protocol, value, bits alanları kaydediyor
    const buttonRef = database.ref('/remotes/' + currentRemoteId + '/buttons/' + buttonName);
    buttonRef.once('value')
        .then((snapshot) => {
            const signalData = snapshot.val();
            // Arduino raw dizisi kaydediyor, rawLen değil
            if (!signalData || (!signalData.raw && !signalData.value)) {
                alert(`❌ "${buttonName}" tuşu henüz kaydedilmemiş!`);
                return;
            }
            
            // Arduino /commands/{deviceId} path'ini dinliyor
            // executed=false olarak yazıyoruz, Arduino okuyup sinyal gönderiyor
            const commandRef = database.ref('/commands/' + DEVICE_ID);
            const command = {
                remoteId: currentRemoteId,
                button: buttonName,
                executed: false,
                executedAt: 0
            };
            
            return commandRef.set(command);
        })
        .then(() => {
            console.log('Komut gönderildi');
            
            // Görsel geri bildirim
            const buttons = document.querySelectorAll('#remoteDisplay button');
            buttons.forEach(btn => {
                if (btn.textContent === buttonName || btn.textContent === 'POWER') {
                    btn.style.transform = 'scale(0.9)';
                    setTimeout(() => {
                        btn.style.transform = 'scale(1)';
                    }, 200);
                }
            });
        })
        .catch((error) => {
            alert('❌ Hata: ' + error.message);
        });
}

// Tuş sil
function deleteButton(buttonName) {
    if (!confirm(`"${buttonName}" tuşunu silmek istediğinize emin misiniz?`)) {
        return;
    }
    
    if (!currentRemoteId) return;
    
    database.ref('/remotes/' + currentRemoteId + '/buttons/' + buttonName).remove()
        .then(() => {
            console.log('Tuş silindi');
        })
        .catch((error) => {
            alert('Hata: ' + error.message);
        });
}

// Komut gönder
function sendCommand(command) {
    if (typeof command === 'string') {
        command = { action: command };
    }
    
    database.ref('/commands/' + DEVICE_ID + '/action').set(command)
        .then(() => {
            console.log('Komut gönderildi:', command);
        })
        .catch((error) => {
            console.error('Komut gönderme hatası:', error);
            alert('❌ Komut gönderilemedi: ' + (error.message || 'Bilinmeyen hata'));
        });
}
