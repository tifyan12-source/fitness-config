import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js';
import {
  getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signOut, onAuthStateChanged, updateProfile
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';
import {
  getFirestore, collection, doc, getDoc, getDocs, setDoc, addDoc, updateDoc,
  query, where, orderBy, onSnapshot, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { firebaseConfig } from './firebase-config.js';

const configReady = ['apiKey', 'authDomain', 'projectId', 'appId'].every(key =>
  typeof firebaseConfig[key] === 'string' &&
  firebaseConfig[key].length > 0 &&
  !firebaseConfig[key].startsWith('YOUR_')
);
const authForm = document.getElementById('auth-form');
const authError = document.getElementById('auth-error');
const authSwitch = document.getElementById('auth-switch');
const authSubmit = document.getElementById('auth-submit');
const signupFields = document.getElementById('signup-fields');
const authSwitchPrompt = document.getElementById('auth-switch-prompt');
const app = configReady ? initializeApp(firebaseConfig) : null;
const auth = app ? getAuth(app) : null;
const db = app ? getFirestore(app) : null;

let signupMode = false;
let signupRole = 'coach';
let currentUser = null;
let currentProfile = null;
let activeRole = null;
let connections = [];
let friends = [];
let selectedFriend = null;
let stopChat = null;
let stopRelationships = null;
let profileSetupPromise = null;

function showError(message) { authError.textContent = message; }
function roleTitle(role) { return role === 'coach' ? 'Coach' : 'Trainee'; }
function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function setSignupMode(value) {
  signupMode = value;
  signupFields.style.display = value ? '' : 'none';
  document.getElementById('auth-name').required = value;
  authSubmit.textContent = value ? 'Create account' : 'Sign in';
  authSwitchPrompt.textContent = value ? 'Already have an account?' : 'New here?';
  authSwitch.textContent = value ? 'Sign in' : 'Create an account';
  document.getElementById('auth-password').autocomplete = value ? 'new-password' : 'current-password';
  showError('');
}

authSwitch.addEventListener('click', () => setSignupMode(!signupMode));
document.querySelectorAll('[data-signup-role]').forEach(button => button.addEventListener('click', () => {
  signupRole = button.dataset.signupRole;
  document.querySelectorAll('[data-signup-role]').forEach(option => option.classList.toggle('active', option === button));
}));

authForm.addEventListener('submit', async event => {
  event.preventDefault();
  showError('');
  if (!configReady) {
    showError('Add your Firebase Web app configuration to firebase-config.js, then reload.');
    return;
  }
  const email = document.getElementById('auth-email').value.trim().toLowerCase();
  const password = document.getElementById('auth-password').value;
  authSubmit.disabled = true;
  try {
    if (signupMode) {
      const name = document.getElementById('auth-name').value.trim();
      const credential = await createUserWithEmailAndPassword(auth, email, password);
      profileSetupPromise = (async () => {
        await updateProfile(credential.user, { displayName: name });
        await setDoc(doc(db, 'profiles', credential.user.uid), {
          uid: credential.user.uid, name, email, roles: [signupRole],
          activeRole: signupRole, createdAt: serverTimestamp()
        });
      })();
      await profileSetupPromise;
      profileSetupPromise = null;
    } else {
      await signInWithEmailAndPassword(auth, email, password);
    }
  } catch (error) {
    showError(authErrorText(error));
  } finally {
    authSubmit.disabled = false;
  }
});

function authErrorText(error) {
  const messages = {
    'auth/email-already-in-use': 'An account already uses this email. Sign in instead.',
    'auth/invalid-email': 'Enter a valid email address.',
    'auth/weak-password': 'Use a password with at least 6 characters.',
    'auth/invalid-credential': 'Email or password is incorrect.',
    'auth/network-request-failed': 'Could not reach Firebase. Check your connection and project configuration.'
  };
  return messages[error.code] || error.message || 'Authentication failed.';
}

if (auth) onAuthStateChanged(auth, async user => {
  currentUser = user;
  if (!user) {
    if (stopChat) stopChat();
    stopChat = null;
    if (stopRelationships) stopRelationships();
    stopRelationships = null;
    currentProfile = null;
    connections = [];
    friends = [];
    selectedFriend = null;
    document.getElementById('social-chat').innerHTML = '';
    document.getElementById('friend-list').innerHTML = '';
    document.getElementById('friend-requests').innerHTML = '';
    document.getElementById('social-workouts').innerHTML = '';
    if (window.fitCoachApp) window.fitCoachApp.hideApp();
    return;
  }
  try {
    if (profileSetupPromise) await profileSetupPromise;
    const snapshot = await getDoc(doc(db, 'profiles', user.uid));
    if (!snapshot.exists()) {
      showError('Your account profile is missing. Contact the app administrator.');
      await signOut(auth);
      return;
    }
    currentProfile = { uid: user.uid, ...snapshot.data() };
    activeRole = currentProfile.activeRole;
    await loadRoleData();
    renderProfileMenu();
    window.fitCoachApp.showApp(activeRole);
    renderInvites();
  } catch (error) {
    showError(`Could not load your profile: ${error.message}`);
  }
});

function loadRoleData() {
  if (stopRelationships) stopRelationships();
  const field = activeRole === 'coach' ? 'coachId' : 'traineeId';
  const relationQuery = query(collection(db, 'relationships'), where(field, '==', currentUser.uid), where('status', '==', 'active'));
  return new Promise((resolve, reject) => {
    let firstSnapshot = true;
    stopRelationships = onSnapshot(relationQuery, result => {
      try {
        if (activeRole === 'coach') {
          connections = result.docs.map(s => ({ ...s.data(), uid: s.data().traineeId }));
          window.fitCoachApp.setIdentity(currentProfile, activeRole, connections, null);
          renderNetworkGraph();
        } else {
          const link = result.docs[0]?.data();
          connections = link ? [{ uid: link.coachId, name: link.coachName, email: link.coachEmail }] : [];
          window.fitCoachApp.setIdentity({ ...currentProfile, plan: link?.plan, start: link?.start }, activeRole, [], link ? { uid: link.coachId, name: link.coachName } : null);
        }
        if (firstSnapshot) { firstSnapshot = false; resolve(); }
      } catch (error) {
        if (firstSnapshot) { firstSnapshot = false; reject(error); }
        else toast(`Could not update your relationship view: ${error.message}`);
      }
    }, error => {
      if (firstSnapshot) { firstSnapshot = false; reject(error); }
      else toast(`Could not refresh relationships: ${error.message}`);
    });
  });
}

function renderProfileMenu() {
  const button = document.getElementById('profile-menu-button');
  const menu = document.getElementById('profile-menu-panel');
  button.textContent = `${currentProfile.name} · ${roleTitle(activeRole)} ▾`;
  const roles = currentProfile.roles || [];
  menu.innerHTML = `${roles.map(role => `<button onclick="switchProfile('${role}')">${role === activeRole ? '✓ ' : ''}Use ${roleTitle(role)} profile</button>`).join('')}
    ${roles.length < 2 ? `<button onclick="addProfile('${roles.includes('coach') ? 'trainee' : 'coach'}')">+ Add ${roles.includes('coach') ? 'Trainee' : 'Coach'} profile</button>` : ''}
    <button onclick="signOutUser()">Sign out</button>`;
}
window.toggleProfileMenu = () => document.getElementById('profile-menu-panel').classList.toggle('open');
window.switchProfile = async role => {
  if (!currentProfile.roles.includes(role)) return;
  try {
    activeRole = role;
    await updateDoc(doc(db, 'profiles', currentUser.uid), { activeRole: role });
    currentProfile.activeRole = role;
    await loadRoleData();
    renderProfileMenu();
    window.fitCoachApp.showApp(role);
    document.getElementById('profile-menu-panel').classList.remove('open');
  } catch (error) {
    activeRole = currentProfile.activeRole;
    toast(`Could not switch profile: ${error.message}`);
  }
};
window.addProfile = async role => {
  if (currentProfile.roles.includes(role)) return;
  try {
    currentProfile.roles = [...currentProfile.roles, role];
    currentProfile.activeRole = role;
    activeRole = role;
    await updateDoc(doc(db, 'profiles', currentUser.uid), { roles: currentProfile.roles, activeRole: role });
    await loadRoleData();
    renderProfileMenu();
    window.fitCoachApp.showApp(role);
  } catch (error) { toast(`Could not add profile: ${error.message}`); }
};
window.signOutUser = () => signOut(auth);

window.addTrainee = async () => {
  const name = document.getElementById('new-name').value.trim();
  const email = document.getElementById('new-email').value.trim().toLowerCase();
  const plan = document.getElementById('new-plan').value.replace(/\s*\(.*\)$/, '');
  const start = document.getElementById('new-start').value;
  const note = document.getElementById('new-invite-note').value.trim();
  const err = document.getElementById('add-error');
  if (!name) return err.textContent = 'Please enter a name.';
  if (!/^\S+@\S+\.\S+$/.test(email)) return err.textContent = 'Please enter a valid email.';
  if (email === currentUser.email.toLowerCase()) return err.textContent = 'You cannot invite your own account.';
  if (!start) return err.textContent = 'Please pick a start date.';
  try {
    await addDoc(collection(db, 'relationships'), {
      coachId: currentUser.uid, coachName: currentProfile.name, coachEmail: currentUser.email,
      traineeEmail: email, traineeName: name, plan, start, note, status: 'pending', createdAt: serverTimestamp()
    });
    closeModal('add-trainee-modal');
    toast(`Invitation sent to ${email}. They can accept it after signing in.`);
    renderInvites();
  } catch (error) {
    err.textContent = `Could not send invitation: ${error.message}`;
  }
};
const localAssignPlan = window.assignPlan;
window.assignPlan = async () => {
  const traineeId = document.getElementById('assign-trainee').value;
  const plan = document.getElementById('assign-plan').value.replace(/\s*\(.*\)$/, '');
  const start = document.getElementById('assign-start').value;
  if (!traineeId || !start) return;
  try {
    const result = await getDocs(query(
      collection(db, 'relationships'),
      where('coachId', '==', currentUser.uid),
      where('traineeId', '==', traineeId),
      where('status', '==', 'active')
    ));
    if (result.empty) return toast('This trainee is not connected to your coach profile.');
    await updateDoc(doc(db, 'relationships', result.docs[0].id), { plan, start });
    localAssignPlan();
    await loadRoleData();
  } catch (error) { toast(`Could not assign plan: ${error.message}`); }
};

async function renderInvites() {
  if (!currentUser) return;
  const containers = activeRole === 'trainee'
    ? [document.getElementById('relationship-invites'), document.getElementById('trainee-extra-invites'), document.getElementById('inline-invites')].filter(Boolean)
    : [document.getElementById('coach-invites')].filter(Boolean);
  if (!containers.length) return;
  try {
    const pending = activeRole === 'trainee'
      ? await getDocs(query(collection(db, 'relationships'), where('traineeEmail', '==', currentUser.email.toLowerCase()), where('status', '==', 'pending')))
      : await getDocs(query(collection(db, 'relationships'), where('coachId', '==', currentUser.uid), where('status', '==', 'pending')));
    const markup = pending.docs.map(item => {
      const invite = item.data();
      return `<div class="notif-item"><div style="flex:1">${activeRole === 'trainee' ? `Invitation from <strong>${escapeHtml(invite.coachName)}</strong>` : `Invite sent to <strong>${escapeHtml(invite.traineeEmail)}</strong>`}
      ${invite.plan ? ` · ${escapeHtml(invite.plan)}` : ''}${invite.note ? `<div class="trainee-status" style="margin-top:4px">${escapeHtml(invite.note)}</div>` : ''}</div>
      ${activeRole === 'trainee' ? `<button class="btn btn-primary btn-sm" onclick="acceptCoachInvite('${item.id}')">Accept</button>` : '<span class="pill pill-gray">Pending</span>'}</div>`;
    }).join('');
    containers.forEach(container => { container.innerHTML = markup; });
  } catch (error) {
    containers.forEach(container => { container.textContent = `Could not load invitations: ${error.message}`; });
  }
}
window.acceptCoachInvite = async id => {
  try {
    if (!currentProfile.roles.includes('trainee')) {
      if (!confirm('Add a Trainee profile and accept this coach invitation?')) return;
      currentProfile.roles = [...currentProfile.roles, 'trainee'];
      currentProfile.activeRole = 'trainee';
      activeRole = 'trainee';
      await updateDoc(doc(db, 'profiles', currentUser.uid), { roles: currentProfile.roles, activeRole });
    }
    await updateDoc(doc(db, 'relationships', id), {
      status: 'active', traineeId: currentUser.uid, traineeName: currentProfile.name, acceptedAt: serverTimestamp()
    });
    currentProfile.plan = (await getDoc(doc(db, 'relationships', id))).data().plan;
    await loadRoleData();
    renderProfileMenu();
    window.fitCoachApp.showApp(activeRole);
    renderInvites();
    toast('Coach connection added.');
  } catch (error) {
    toast(`Could not accept invitation: ${error.message}`);
  }
};

function renderNetworkGraph() {
  const el = document.getElementById('network-graph');
  if (!el) return;
  const trainees = connections || [];
  if (!trainees.length) {
    el.innerHTML = '<div class="empty">No trainees connected yet. Invite a trainee by email to start your network.</div>';
    return;
  }
  el.innerHTML = `<div class="network-coach"><strong>${escapeHtml(currentProfile?.name || 'Coach')}</strong><div class="trainee-status">Coach · ${trainees.length} connected trainee${trainees.length === 1 ? '' : 's'}</div></div>
    <div style="height:18px;border-left:2px solid var(--accent);margin-left:24px"></div>
    <div class="network-trainees">${trainees.map(t => `<div class="network-person"><div class="trainee-name">${escapeHtml(t.traineeName || t.name || 'Trainee')}</div><div class="trainee-status">${escapeHtml(t.traineeEmail || t.email || '')}</div>${t.plan ? `<div class="trainee-status" style="margin-top:5px">${escapeHtml(t.plan)}</div>` : ''}</div>`).join('')}</div>`;
}

window.sendFriendRequest = async () => {
  const input = document.getElementById('friend-email');
  const email = input.value.trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email) || email === currentUser.email.toLowerCase()) return toast('Enter another user’s valid email address.');
  try {
    await addDoc(collection(db, 'friendRequests'), {
      senderId: currentUser.uid, senderEmail: currentUser.email.toLowerCase(), senderName: currentProfile.name,
      recipientEmail: email, status: 'pending', createdAt: serverTimestamp()
    });
    input.value = '';
    toast('Friend request sent.');
    renderSocial();
  } catch (error) { toast(`Could not send request: ${error.message}`); }
};

async function loadFriends() {
  const result = await getDocs(query(collection(db, 'friendships'), where('memberIds', 'array-contains', currentUser.uid)));
  friends = result.docs.map(snapshot => {
    const data = snapshot.data(), index = data.memberIds.indexOf(currentUser.uid), friendIndex = index === 0 ? 1 : 0;
    return { id: data.memberIds[friendIndex], name: data.memberNames[friendIndex], email: data.memberEmails[friendIndex], friendshipId: snapshot.id };
  });
  return friends;
}

window.acceptFriendRequest = async id => {
  try {
    const requestRef = doc(db, 'friendRequests', id);
    const request = (await getDoc(requestRef)).data();
    await updateDoc(requestRef, { status: 'accepted', recipientId: currentUser.uid, recipientName: currentProfile.name, acceptedAt: serverTimestamp() });
    const ids = [request.senderId, currentUser.uid].sort();
    await setDoc(doc(db, 'friendships', ids.join('_')), {
      memberIds: ids,
      memberNames: ids.map(uid => uid === currentUser.uid ? currentProfile.name : request.senderName),
      memberEmails: ids.map(uid => uid === currentUser.uid ? currentUser.email.toLowerCase() : request.senderEmail),
      requestId: id, createdAt: serverTimestamp()
    });
    await setDoc(doc(db, 'conversations', ids.join('_')), {
      memberIds: ids,
      memberNames: ids.map(uid => uid === currentUser.uid ? currentProfile.name : request.senderName),
      createdAt: serverTimestamp()
    });
    await renderSocial();
  } catch (error) { toast(`Could not accept friend request: ${error.message}`); }
};

async function openFriend(friend) {
  selectedFriend = friend;
  document.getElementById('social-chat-title').textContent = friend.name;
  document.getElementById('social-message-input').disabled = false;
  document.getElementById('social-send').disabled = false;
  if (stopChat) stopChat();
  const members = [currentUser.uid, friend.id].sort();
  const conversationId = members.join('_');
  stopChat = onSnapshot(query(collection(db, 'conversations', conversationId, 'messages'), orderBy('createdAt')), snapshot => {
    const messages = snapshot.docs.map(item => item.data());
    document.getElementById('social-chat').innerHTML = messages.map(message =>
      `<div class="social-post"><div class="social-post-header"><strong>${escapeHtml(message.senderName)}</strong><span>${message.createdAt?.toDate ? message.createdAt.toDate().toLocaleString() : ''}</span></div><div>${escapeHtml(message.text)}</div></div>`
    ).join('') || '<div class="empty">No messages yet. Say hello!</div>';
  }, error => toast(`Could not load conversation: ${error.message}`));
  renderSocialFriends();
}

window.sendSocialMessage = async () => {
  const input = document.getElementById('social-message-input');
  const text = input.value.trim();
  if (!selectedFriend || !text) return;
  try {
    const conversationId = [currentUser.uid, selectedFriend.id].sort().join('_');
    await addDoc(collection(db, 'conversations', conversationId, 'messages'), {
      senderId: currentUser.uid, senderName: currentProfile.name, text, createdAt: serverTimestamp()
    });
    input.value = '';
  } catch (error) { toast(`Could not send message: ${error.message}`); }
};

function renderSocialFriends() {
  const el = document.getElementById('friend-list');
  if (!el) return;
  el.innerHTML = friends.map(friend => `<div class="friend-row${selectedFriend?.id === friend.id ? ' active' : ''}" onclick="openSocialFriend('${friend.id}')"><div class="trainee-avatar" style="background:#dbeafe;color:#1d4ed8">${escapeHtml((friend.name || '?').slice(0, 1).toUpperCase())}</div><div><div class="trainee-name">${escapeHtml(friend.name)}</div><div class="trainee-status">${escapeHtml(friend.email)}</div></div></div>`).join('') ||
    '<div class="empty">No friends yet. Add someone by email.</div>';
}
window.openSocialFriend = id => {
  const friend = friends.find(item => item.id === id);
  if (friend) openFriend(friend).catch(error => toast(`Could not open conversation: ${error.message}`));
};

async function renderSocial() {
  if (!currentUser) return;
  try {
    const requestResult = await getDocs(query(collection(db, 'friendRequests'), where('recipientEmail', '==', currentUser.email.toLowerCase()), where('status', '==', 'pending')));
    const requestHtml = requestResult.docs.map(item => `<div class="notif-item"><div style="flex:1">Friend request from <strong>${escapeHtml(item.data().senderName)}</strong></div><button class="btn btn-primary btn-sm" onclick="acceptFriendRequest('${item.id}')">Accept</button></div>`).join('');
    await loadFriends();
    renderSocialFriends();
    const postResult = await getDocs(query(collection(db, 'workoutPosts'), where('audience', 'array-contains', currentUser.uid)));
    const posts = postResult.docs.map(item => ({ id: item.id, ...item.data() }))
      .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
    const renderedPosts = await Promise.all(posts.map(async post => {
      const commentDocs = await getDocs(query(collection(db, 'workoutPosts', post.id, 'comments'), orderBy('createdAt')));
      const comments = commentDocs.docs.map(item => item.data()).map(comment =>
        `<div class="comment"><div class="comment-body"><div class="comment-name">${escapeHtml(comment.authorName)} <span class="comment-time">${comment.createdAt?.toDate ? comment.createdAt.toDate().toLocaleString() : ''}</span></div><div class="comment-text">${escapeHtml(comment.text)}</div></div></div>`
      ).join('');
      return `<article class="social-post"><div class="social-post-header"><strong>${escapeHtml(post.authorName)}</strong><span>${escapeHtml(post.workoutDate || '')}</span></div><div>Completed <strong>${escapeHtml(post.workoutTitle)}</strong></div>${comments}
        <div class="comment-input-row"><textarea class="comment-input" rows="1" id="workout-comment-${post.id}" placeholder="Comment on this workout..."></textarea><button class="btn btn-secondary btn-sm" onclick="commentOnWorkout('${post.id}')">Comment</button></div></article>`;
    }));
    document.getElementById('friend-requests').innerHTML = requestHtml || '<div class="empty">No pending requests.</div>';
    document.getElementById('social-workouts').innerHTML = renderedPosts.join('') || '<div class="empty">Completed workouts shared by you, your trainees, or friends will appear here.</div>';
  } catch (error) {
    document.getElementById('social-workouts').textContent = `Could not load community data: ${error.message}`;
  }
}
window.commentOnWorkout = async postId => {
  const input = document.getElementById(`workout-comment-${postId}`);
  const text = input.value.trim();
  if (!text) return;
  try {
    await addDoc(collection(db, 'workoutPosts', postId, 'comments'), {
      authorId: currentUser.uid, authorName: currentProfile.name, text, createdAt: serverTimestamp()
    });
    input.value = '';
    await renderSocial();
  } catch (error) { toast(`Could not comment on workout: ${error.message}`); }
};

window.fitCoachCloud = {
  async submitFeedback(entry) {
    if (!currentUser) throw new Error('Please sign in first');
    await addDoc(collection(db, 'feedback'), {
      ...entry,
      authorId: currentUser.uid,
      authorName: currentProfile?.name || '',
      authorEmail: currentUser.email || '',
      createdAt: serverTimestamp()
    });
  },
  async publishWorkout(workoutTitle, workoutDate) {
    if (!currentUser || activeRole !== 'trainee') return;
    try {
      await loadFriends();
      const postRef = doc(db, 'workoutPosts', `${currentUser.uid}_${workoutDate}`);
      if ((await getDoc(postRef)).exists()) return;
      await setDoc(postRef, {
      authorId: currentUser.uid, authorName: currentProfile.name,
      workoutTitle, workoutDate, audience: [...new Set([currentUser.uid, ...friends.map(friend => friend.id), ...connections.map(person => person.uid)])],
      createdAt: serverTimestamp()
      });
    } catch (error) { toast(`Could not share workout: ${error.message}`); }
  }
};

document.addEventListener('click', event => {
  if (!event.target.closest('.profile-menu')) document.getElementById('profile-menu-panel').classList.remove('open');
});

window.renderNetworkGraph = renderNetworkGraph;
window.renderSocial = renderSocial;
window.renderInvites = renderInvites;

if (!configReady) {
  document.querySelector('#auth-screen .status-banner').textContent =
    'Firebase is not configured yet. Add the Web app config to firebase-config.js to enable sign-in.';
}
