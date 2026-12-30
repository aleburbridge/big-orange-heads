//! Session membership and signaling only. The browser host owns all gameplay.
use rand::random;
use serde::Deserialize;
use serde_json::{Value, json};
use std::collections::HashMap;
use tokio::sync::broadcast::Sender;

// One receiver per socket. A lagging receiver disconnects and resumes from
// its private snapshot rather than silently missing a reliable action.
pub type Outbox = Sender<Value>;

#[derive(Deserialize)]
#[serde(tag = "op", rename_all = "lowercase")]
pub enum Request {
    Host,
    Join {
        room: String,
        name: String,
        token: Option<String>,
    },
    Lock {
        roster: Option<Vec<String>>,
    },
    Remove {
        id: String,
    },
    Signal {
        id: Option<String>,
        session: Option<String>,
        data: Value,
    },
}

struct Seat {
    name: String,
    token: String,
    session: String,
    phone: Option<Outbox>,
}

struct Room {
    host: Outbox,
    locked: bool,
    seats: HashMap<String, Seat>,
}

impl Room {
    fn remove(&mut self, id: &str) {
        if let Some(seat) = self.seats.remove(id) {
            if let Some(phone) = seat.phone {
                reject(&phone, "The host removed this seat.");
            }
            let _ = self.host.send(json!({"op":"removed", "id":id}));
        }
    }
}

fn reject(out: &Outbox, message: &str) {
    let _ = out.send(json!({"op":"error","message":message}));
}

pub struct Member {
    room: String,
    player: Option<String>,
    out: Outbox,
}

#[derive(Default)]
pub struct Lobbies(HashMap<String, Room>);

impl Lobbies {
    pub fn enter(&mut self, hello: Request, out: Outbox) -> Result<Member, &'static str> {
        match hello {
            Request::Host => {
                let mut room = format!("{:08X}", random::<u32>());
                while self.0.contains_key(&room) {
                    room = format!("{:08X}", random::<u32>());
                }
                self.0.insert(
                    room.clone(),
                    Room {
                        host: out.clone(),
                        locked: false,
                        seats: HashMap::new(),
                    },
                );
                let _ = out.send(json!({"op":"lobby","room":room}));
                Ok(Member {
                    room,
                    player: None,
                    out,
                })
            }
            Request::Join { room, name, token } => {
                let lobby = self
                    .0
                    .get_mut(&room)
                    .ok_or("Lobby closed. Scan a new QR code.")?;
                let id = if let Some(token) = token {
                    lobby
                        .seats
                        .iter()
                        .find_map(|(id, seat)| (seat.token == token).then(|| id.clone()))
                        .ok_or("Seat expired. Join again from the lobby.")?
                } else {
                    if lobby.locked {
                        return Err("The game is already in progress.");
                    }
                    if lobby.seats.len() >= 8 {
                        return Err("The lobby is full.");
                    }
                    let name = name.trim();
                    if name.is_empty()
                        || name.chars().count() > 24
                        || name.chars().any(char::is_control)
                    {
                        return Err("Enter a name of 1–24 characters.");
                    }
                    let id = format!("{:016x}", random::<u64>());
                    lobby.seats.insert(
                        id.clone(),
                        Seat {
                            name: name.to_owned(),
                            token: format!("{:032x}", random::<u128>()),
                            session: String::new(),
                            phone: None,
                        },
                    );
                    id
                };
                let seat = lobby.seats.get_mut(&id).unwrap();
                if let Some(old) = seat.phone.replace(out.clone()) {
                    // The new tab still owns the shared resume credential.
                    let _ = old.send(json!({
                        "op": "error", "code": "seat_replaced",
                        "message": "This seat reconnected in another tab."
                    }));
                }
                seat.session = format!("{:016x}", random::<u64>());
                let _ = out.send(json!({"op":"seat","id":id,"name":seat.name,"token":seat.token}));
                let _ = lobby
                    .host
                    .send(json!({"op":"peer", "id":id, "name":seat.name,"session":seat.session}));
                Ok(Member {
                    room,
                    player: Some(id),
                    out,
                })
            }
            _ => Err("Create or join a lobby first."),
        }
    }

    pub fn forward(&mut self, member: &Member, request: Request) {
        let Some(lobby) = self.0.get_mut(&member.room) else {
            return;
        };
        if let Some(id) = &member.player {
            // Phone identity comes from this socket, never from user-supplied fields.
            if let Some(seat) = lobby.seats.get(id)
                && seat
                    .phone
                    .as_ref()
                    .is_some_and(|p| p.same_channel(&member.out))
                && let Request::Signal { data, .. } = request
            {
                let _ = lobby
                    .host
                    .send(json!({"op":"signal","id":id,"session":seat.session,"data":data}));
            }
            return;
        }
        if !lobby.host.same_channel(&member.out) {
            return;
        }
        match request {
            Request::Signal {
                id: Some(id),
                session: Some(session),
                data,
            } => {
                if let Some(seat) = lobby.seats.get(&id)
                    && seat.session == session
                    && let Some(phone) = &seat.phone
                {
                    let _ = phone.send(json!({"op":"signal","data":data}));
                }
            }
            Request::Lock { roster } => {
                lobby.locked = roster.is_some();
                if let Some(roster) = roster {
                    // Include only the host's start-time snapshot, even if a join raced Start.
                    let extras: Vec<_> = lobby
                        .seats
                        .keys()
                        .filter(|id| !roster.contains(id))
                        .cloned()
                        .collect();
                    for id in extras {
                        lobby.remove(&id);
                    }
                }
            }
            Request::Remove { id } if !lobby.locked => lobby.remove(&id),
            _ => {}
        }
    }

    pub fn leave(&mut self, member: Member) {
        let Some(lobby) = self.0.get_mut(&member.room) else {
            return;
        };
        if let Some(id) = member.player {
            if let Some(seat) = lobby.seats.get_mut(&id)
                && seat
                    .phone
                    .as_ref()
                    .is_some_and(|p| p.same_channel(&member.out))
            {
                seat.phone = None;
                let _ = lobby
                    .host
                    .send(json!({"op":"left","id":id,"session":seat.session}));
            }
        } else if lobby.host.same_channel(&member.out) {
            for seat in lobby.seats.values() {
                if let Some(phone) = &seat.phone {
                    reject(phone, "Lobby closed. Scan a new QR code.");
                }
            }
            self.0.remove(&member.room);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::sync::broadcast::{Receiver, channel};

    fn host(lobbies: &mut Lobbies) -> (Member, Receiver<Value>) {
        let (tx, mut rx) = channel(64);
        let host = lobbies.enter(Request::Host, tx).unwrap();
        assert_eq!(rx.try_recv().unwrap()["room"], host.room);
        (host, rx)
    }

    fn join(host: &Member, token: Option<String>) -> Request {
        Request::Join {
            room: host.room.clone(),
            name: "Alex".into(),
            token,
        }
    }

    #[test]
    fn only_private_token_reclaims_a_locked_seat() {
        let mut rooms = Lobbies::default();
        let (owner, mut events) = host(&mut rooms);
        let (phone, mut replies) = channel(8);
        let old = rooms.enter(join(&owner, None), phone).unwrap();
        let welcome = replies.try_recv().unwrap();
        let first = events.try_recv().unwrap();
        assert!(first.get("token").is_none());
        let id = old.player.clone().unwrap();
        rooms.forward(
            &owner,
            Request::Lock {
                roster: Some(vec![id.clone()]),
            },
        );
        assert!(rooms.enter(join(&owner, None), channel(1).0).is_err());
        assert!(
            rooms
                .enter(join(&owner, Some(id.clone())), channel(1).0)
                .is_err()
        );

        let (tx, mut inbox) = channel(8);
        let new = rooms
            .enter(
                join(&owner, Some(welcome["token"].as_str().unwrap().into())),
                tx,
            )
            .unwrap();
        let replacement = replies.try_recv().unwrap();
        assert_eq!(replacement["op"], "error");
        assert_eq!(replacement["code"], "seat_replaced");
        assert_eq!(inbox.try_recv().unwrap()["id"], id);
        let second = events.try_recv().unwrap();
        assert_ne!(first["session"], second["session"]);
        // Neither stale ICE nor a delayed socket close may evict the replacement.
        rooms.forward(
            &owner,
            Request::Signal {
                id: Some(id.clone()),
                session: Some(first["session"].as_str().unwrap().into()),
                data: json!("old"),
            },
        );
        assert!(inbox.try_recv().is_err());
        rooms.forward(
            &old,
            Request::Signal {
                id: None,
                session: None,
                data: json!("old"),
            },
        );
        rooms.leave(old);
        assert!(events.try_recv().is_err());
        rooms.forward(
            &new,
            Request::Signal {
                id: Some("someone else".into()),
                session: None,
                data: json!("new"),
            },
        );
        let signal = events.try_recv().unwrap();
        assert_eq!(signal["id"], id);
        assert_eq!(signal["session"], second["session"]);
        rooms.leave(new);
        assert_eq!(events.try_recv().unwrap()["op"], "left");
    }

    #[test]
    fn capacity_lock_races_and_host_shutdown() {
        let mut rooms = Lobbies::default();
        let (owner, mut events) = host(&mut rooms);
        let mut phones = vec![];
        let mut ids = vec![];
        for _ in 0..8 {
            let (tx, mut rx) = channel(4);
            let member = rooms.enter(join(&owner, None), tx).unwrap();
            ids.push(member.player.clone().unwrap());
            assert_eq!(rx.try_recv().unwrap()["op"], "seat");
            assert_eq!(events.try_recv().unwrap()["op"], "peer");
            phones.push((member, rx));
        }
        assert!(rooms.enter(join(&owner, None), channel(1).0).is_err());
        rooms.forward(&phones[0].0, Request::Remove { id: ids[1].clone() });
        assert!(events.try_recv().is_err());
        let late = ids.pop().unwrap();
        rooms.forward(&owner, Request::Lock { roster: Some(ids) });
        assert_eq!(events.try_recv().unwrap()["id"], late);
        assert_eq!(phones.pop().unwrap().1.try_recv().unwrap()["op"], "error");
        rooms.forward(&owner, Request::Lock { roster: None });
        assert!(rooms.enter(join(&owner, None), channel(4).0).is_ok());
        rooms.leave(owner);
        for (_, mut inbox) in phones {
            assert_eq!(inbox.try_recv().unwrap()["op"], "error");
        }
        assert!(rooms.0.is_empty());
    }
    #[test]
    fn identical_names_and_signals_never_cross_rooms() {
        let mut rooms = Lobbies::default();
        let (owner, mut host_rx) = host(&mut rooms);
        let (other, mut other_rx) = host(&mut rooms);
        let (tx, mut rx) = channel(4);
        let member = rooms.enter(join(&owner, None), tx).unwrap();
        let welcome = rx.try_recv().unwrap();
        let token = welcome["token"].as_str().unwrap().to_owned();
        let peer = host_rx.try_recv().unwrap();
        assert!(
            rooms
                .enter(join(&other, Some(token)), channel(4).0)
                .is_err()
        );
        let (tx2, mut rx2) = channel(4);
        let _seat = rooms.enter(join(&other, None), tx2).unwrap();
        assert_ne!(rx2.try_recv().unwrap()["id"], welcome["id"]);
        other_rx.try_recv().unwrap();
        rooms.forward(
            &other,
            Request::Signal {
                id: member.player.clone(),
                session: Some(peer["session"].as_str().unwrap().into()),
                data: json!("foreign"),
            },
        );
        assert!(rx.try_recv().is_err());
        rooms.leave(owner);
        assert_eq!(rx.try_recv().unwrap()["op"], "error");
        assert!(rx2.try_recv().is_err());
        assert!(other_rx.try_recv().is_err());
    }
}
