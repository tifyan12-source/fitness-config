
// ======================================================
// GROUP CHATS (athlete-to-athlete, using Firestore)
// ======================================================
// Collection: 'groupChats' - { name, icon, memberIds, createdAt, createdBy }
// Sub-collection: 'groupChats/{id}/messages' - { senderId, senderName, text, createdAt }

window.createFirestoreGroup = async (name, icon, memberIds) => {
  if (!currentUser) return;
  try {
    const ref = await addDoc(collection(db, 'groupChats'), {
      name, icon, memberIds: [currentUser.uid, ...memberIds],
      createdBy: currentUser.uid, createdAt: serverTimestamp()
    });
    return ref.id;
  } catch (error) { toast(`Could not create group: ${error.message}`); }
};

window.sendGroupMessage = async (groupId, text) => {
  if (!currentUser || !text) return;
  try {
    await addDoc(collection(db, 'groupChats', groupId, 'messages'), {
      senderId: currentUser.uid, senderName: currentProfile.name, text, createdAt: serverTimestamp()
    });
  } catch (error) { toast(`Could not send message: ${error.message}`); }
};

// ======================================================
// ATHLETE CONNECTIONS (squad / peer discovery)
// ======================================================
// Collection: 'athleteConnections' - { requesterId, recipientId, status, createdAt }

window.sendAthleteConnectRequest = async (recipientId) => {
  if (!currentUser) return;
  try {
    await addDoc(collection(db, 'athleteConnections'), {
      requesterId: currentUser.uid, requesterName: currentProfile.name,
      recipientId, status: 'pending', createdAt: serverTimestamp()
    });
    toast('Connection request sent!');
  } catch (error) { toast(`Could not send request: ${error.message}`); }
};

// ======================================================
// PLAN EXPIRY — hook real data into UI reminders
// ======================================================
// Called after trainee loads their relationship (coach-trainee link)
function maybeShowAthleteReminder(link) {
  if (window.renderAthletePlanReminder && link) {
    window.renderAthletePlanReminder(link);
  }
}

// Called after coach loads connections list
function maybeShowCoachReminders(conns) {
  if (window.renderCoachPlanReminders && conns && conns.length) {
    window.renderCoachPlanReminders(conns);
  }
}
