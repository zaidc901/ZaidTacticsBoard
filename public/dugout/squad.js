/* The Dugout — squads: generated players, ageing by position, and best-XI selection. Pure functions, no DOM. */
(function () {
  // Regional name pools. First × last names give thousands of combinations per region, so names rarely repeat.
  const P = s => s.split(' ');
  const NAMES = {
    english: { f: P('Jack Harry Oliver George Charlie Jacob Thomas James Joshua William Callum Kyle Ryan Liam Connor Lewis Jamie Aaron Ben Sam Luke Josh Dan Tom Joe Alfie Archie Reece Kieran Declan Mason Jordan Tyler Bradley Jake Ollie Rhys Ethan Owen Morgan Danny Marcus Jayden Nathan Curtis Lee Craig Scott Ross Conor'), l: P('Smith Jones Taylor Brown Williams Wilson Johnson Davies Robinson Wright Thompson Evans Walker White Roberts Green Hall Wood Jackson Clarke Hughes Edwards Turner Hill Cooper Ward Morris Moore King Harris Baker Lewis Martin Allen Young Watson Mitchell Bell Carter Shaw Bennett Murphy Kelly Barnes Fisher Cole Hart Fletcher Grant Holmes Lloyd Mason Pearce Reid Spencer Stone Webb Weston Rowe Dawson Pope Gibbs Sharpe Doyle Burke Quinn') },
    spanish: { f: P('Alejandro Pablo Hugo Álvaro Adrián Sergio Javier Daniel Diego Carlos Mario Raúl Iker Unai Marcos Rubén Iván Jorge Andrés Gonzalo Íñigo Mikel Jon Óscar Fernando Nacho Dani Rodrigo Martín Lucas Joaquín Santiago Matías Nicolás Facundo Agustín Thiago Emiliano Lautaro Valentín Bruno Franco Julián Camilo Sebastián Esteban Gabriel Ignacio Tomás Ezequiel'), l: P('García Fernández González Rodríguez López Martínez Sánchez Pérez Gómez Martín Jiménez Ruiz Hernández Díaz Moreno Muñoz Álvarez Romero Alonso Gutiérrez Navarro Torres Domínguez Vázquez Ramos Gil Ramírez Serrano Blanco Molina Morales Suárez Ortega Delgado Castro Ortiz Rubio Marín Sanz Núñez Iglesias Medina Garrido Cortés Castillo Santos Lozano Guerrero Cano Prieto Méndez Cruz Calvo Gallego Vidal León Herrera Peña Flores Cabrera Campos Vega Fuentes Carrasco Diez Aguilar Pascual Herrero') },
    portuguese: { f: P('João Pedro Gabriel Lucas Matheus Rafael Gustavo Felipe Bruno Thiago Vinícius Rodrigo Diogo Tiago Rúben André Gonçalo Bernardo Rui Nuno Miguel Ricardo Paulo Eduardo Leonardo Henrique Caio Renan Danilo Everton Douglas Wesley Willian Fabinho Renato Igor Luan Murilo Alisson Ederson Marcelo Raphinha Endrick Arthur Hugo Fábio Sérgio Vitor Nélson'), l: P('Silva Santos Oliveira Souza Rodrigues Ferreira Alves Pereira Lima Gomes Costa Ribeiro Martins Carvalho Almeida Lopes Soares Fernandes Vieira Barbosa Rocha Dias Nascimento Andrade Moreira Nunes Marques Machado Mendes Freitas Cardoso Ramos Gonçalves Santana Teixeira Araújo Correia Pinto Moura Cavalcanti Monteiro Campos Fonseca Neves Brito Coelho Matos Tavares Peixoto Sá Leal Batista Castro Reis Guerreiro Patrício Palhinha') },
    italian: { f: P('Lorenzo Leonardo Francesco Alessandro Matteo Andrea Gabriele Riccardo Tommaso Edoardo Federico Giuseppe Antonio Marco Luca Davide Simone Nicolò Stefano Daniele Fabio Roberto Paolo Giovanni Pietro Mattia Samuele Filippo Christian Manuel Gianluca Alessio Michele Emanuele Giacomo Domenico Salvatore Claudio Enrico Vincenzo'), l: P('Rossi Russo Ferrari Esposito Bianchi Romano Colombo Ricci Marino Greco Bruno Gallo Conti De Luca Mancini Costa Giordano Rizzo Lombardi Moretti Barbieri Fontana Santoro Mariani Rinaldi Caruso Ferrara Galli Martini Leone Longo Gentile Martinelli Vitale Lombardo Serra Coppola De Santis D’Angelo Marchetti Parisi Villa Conte Ferraro Ferri Fabbri Bianco Marini Grasso Valentini Messina Sala De Rosa Gatti Pellegrini Palumbo Sanna Farina Rizzi Monti Cattaneo Morelli Amato Silvestri') },
    german: { f: P('Lukas Leon Finn Jonas Paul Luca Felix Maximilian Elias Noah Ben Tim Niklas Julian Jan Moritz Florian Tobias Sebastian Kevin Marco Dennis Philipp Fabian Christian Stefan Matthias Kai Robin Marvin Nico Leroy Joshua Kilian Malte Lennart Timo Benedikt Jannik Henrik Pascal Dominik Mats Thilo Hannes Lars Jonathan'), l: P('Müller Schmidt Schneider Fischer Weber Meyer Wagner Becker Schulz Hoffmann Schäfer Koch Bauer Richter Klein Wolf Schröder Neumann Schwarz Zimmermann Braun Krüger Hofmann Hartmann Lange Schmitt Werner Krause Meier Lehmann Schmid Schulze Maier Köhler Herrmann König Walter Mayer Huber Kaiser Fuchs Peters Lang Scholz Möller Weiß Jung Hahn Vogel Friedrich Keller Günther Frank Berger Winkler Roth Beck Lorenz Baumann Franke Albrecht Schuster Simon Ludwig Böhm Kraus') },
    french: { f: P('Lucas Hugo Louis Gabriel Arthur Jules Adam Raphaël Théo Nathan Tom Maxime Antoine Alexandre Baptiste Clément Mathis Enzo Kylian Ousmane Kingsley Aurélien Benjamin Théo Romain Florian Kevin Jordan Corentin Dayot Mattéo Rayan Warren Bradley Malo Randal Lilian Mathys Nolan Axel Yanis Wesley Jérémy Pierre Paul Quentin Julien Rémi'), l: P('Martin Bernard Dubois Thomas Robert Richard Petit Durand Leroy Moreau Simon Laurent Lefebvre Michel Garcia David Bertrand Roux Vincent Fournier Morel Girard André Lefèvre Mercier Dupont Lambert Bonnet François Martinez Legrand Garnier Faure Rousseau Blanc Guérin Muller Henry Roussel Nicolas Perrin Morin Mathieu Clément Gauthier Dumont Lopez Fontaine Chevalier Robin Masson Sanchez Gérard Nguyen Boyer Denis Lemaire Duval Joly Gautier Roger Roche Roy Noël Meyer Lucas Meunier') },
    dutch: { f: P('Daan Sem Lucas Levi Finn Milan Jesse Bram Thijs Luuk Ruben Sven Stijn Joost Wout Teun Lars Jens Mats Tijn Niels Koen Rick Tim Bas Sander Jasper Jurriën Xavi Cody Ryan Denzel Micky Brian Joël Quinten Owen Calvin Lutsharel Matthijs Arne Tom Kees Wim Pim Gijs Ties'), l: P('de Jong Jansen de Vries van den Berg van Dijk Bakker Janssen Visser Smit Meijer de Boer Mulder de Groot Bos Vos Peters Hendriks van Leeuwen Dekker Brouwer de Wit Dijkstra Smits de Graaf van der Meer van der Linden Kok Jacobs de Haan Vermeulen van den Heuvel van der Veen van den Broek de Bruijn de Bruin van der Heijden Schouten van Beek Willems van Wijk Hoekstra Koster Prins Huisman Kuipers Timmermans Verbeek Wouters Maas Martens') },
    nordic: { f: P('Erik Lars Anders Johan Magnus Oskar Mikkel Kasper Rasmus Emil Jonas Frederik Mathias Viktor Sebastian Elias Isak Alexander Hugo Ludvig Filip Gustav Nils Sindre Kristoffer Håkon Ola Martin Jens Andreas Jesper Joakim Henrik Simon Tobias Albin Linus Noah William Oliver Mads Christian Thomas Morten Daniel Patrick'), l: P('Hansen Johansen Olsen Larsen Andersen Pedersen Nilsen Kristiansen Jensen Karlsen Johnsen Pettersen Eriksen Berg Haugen Hagen Johannessen Andreassen Jacobsen Dahl Jørgensen Henriksen Lund Halvorsen Sørensen Jakobsen Moen Gundersen Iversen Strand Solberg Svendsen Eide Knutsen Martinsen Paulsen Bakken Kristensen Mathisen Lie Lindqvist Nyström Holm Lindberg Sandberg Engström Ekström Berglund Bergström Sundberg Fredriksson Nilsson Lindgren Axelsson Hedlund Sjöberg') },
    slavic: { f: P('Jakub Kacper Szymon Mateusz Filip Michał Bartosz Wiktor Piotr Dawid Kamil Łukasz Marcin Tomasz Patryk Ivan Luka Marko Mateo Josip Ante Nikola Stefan Lazar Dušan Aleksandar Miloš Vladimir Andriy Oleksandr Mykola Taras Viktor Ruslan Bohdan Tomáš Jan Ondřej Lukáš Adam Vojtěch Martin David Pavel Petr Dominik Igor Denis'), l: P('Nowak Kowalski Wiśniewski Wójcik Kowalczyk Kamiński Lewandowski Zieliński Szymański Woźniak Dąbrowski Kozłowski Jankowski Mazur Kwiatkowski Krawczyk Piotrowski Grabowski Horvat Kovačević Babić Marić Jurić Novak Knežević Vuković Petrović Jovanović Nikolić Marković Đorđević Stojanović Ilić Pavlović Shevchenko Kovalenko Bondarenko Tkachenko Kravchenko Melnyk Svoboda Dvořák Černý Procházka Kučera Veselý Horák Němec Pokorný Marek Pospíšil') },
    african: { f: P('Kwame Kofi Yaw Kwabena Emmanuel Samuel Joseph Daniel Isaac Victor Moses Chidi Obinna Emeka Chinedu Ifeanyi Tunde Segun Ade Femi Sadio Moussa Idrissa Cheikh Mamadou Ismaila Pape Lamine Babacar Serge Wilfried Franck Sébastien Yves Nicolas Ibrahim Abdou Thomas Jordan Inaki Mohammed Ousmane Bakary Seydou Kalidou Edouard Habib Krépin'), l: P('Mensah Owusu Boateng Asante Appiah Osei Addo Danso Ofori Agyemang Okafor Okonkwo Eze Nwosu Adeyemi Onuachu Iwobi Ndidi Osimhen Chukwueze Ayew Partey Kudus Mané Sarr Gueye Diallo Ndiaye Diop Fall Cissé Koulibaly Kouyaté Diatta Touré Koné Kessié Zaha Haller Aurier Bailly Bamba Diomandé Traoré Konaté Camara Coulibaly Sylla Keita Dembélé Sangaré') },
    arabic: { f: P('Mohamed Ahmed Mahmoud Omar Ali Youssef Hassan Hussein Khaled Ibrahim Karim Mostafa Tarek Amr Hamza Achraf Hakim Sofiane Azzedine Nayef Bilal Zakaria Ayoub Abdelhak Salem Firas Saud Fahad Abdullah Nawaf Yasser Sultan Faisal Hamad Turki Waleed Saleh Ayman Ammar Mustafa Haider Ahmed Ziad Rami Nabil Anas'), l: P('Salah Hegazy Elneny Trezeguet Marmoush Ashour Fathy Hamdy Shobeir Gabr Hakimi Ziyech Amrabat Mazraoui En-Nesyri Bounou Saiss Aguerd Ounahi Boufal Amallah Ezzalzouli Al-Dawsari Al-Shehri Al-Faraj Al-Owais Al-Bulaihi Kanno Al-Malki Al-Ghannam Al-Tambakti Al-Burayk Ali Hussein Hammadi Natiq Bayesh Jabbar Hassan Saad Zidane Bentaleb Feghouli Mahrez Belaïli Slimani Bennacer Atal Mandi Benrahma') },
    japanese: { f: P('Haruto Yuto Sota Yuki Hayato Haruki Ryusei Koki Sora Riku Takumi Kaoru Daichi Wataru Ritsu Kyogo Ao Hidemasa Takefusa Kaishu Junya Hiroki Shuto Takehiro Yuta Daizen Keito Ayase Reo Koji Shinji Maya Yoshinori Genki Gaku Hiroshi Kenta Shota Ryota Naoki'), l: P('Sato Suzuki Takahashi Tanaka Watanabe Ito Yamamoto Nakamura Kobayashi Kato Yoshida Yamada Sasaki Yamaguchi Matsumoto Inoue Kimura Hayashi Shimizu Yamazaki Mori Abe Ikeda Hashimoto Yamashita Ishikawa Nakajima Maeda Fujita Ogawa Okada Goto Hasegawa Murakami Kondo Ishii Saito Sakamoto Endo Aoki Fujii Nishimura Fukuda Ota Miura Okamoto Matsuda Nakagawa Doan Kubo Minamino Mitoma Tomiyasu Itakura') },
    korean: { f: P('Min-jun Seo-jun Do-yun Ye-jun Si-woo Ha-jun Ji-ho Joon-ho Hyun-woo Ji-hoon Sung-min Dong-hyun Jae-sung Hee-chan Kang-in Gue-sung Woo-young In-beom Young-gwon Min-jae Seung-ho Tae-hwan Jun-ho Kyung-won Chang-hoon Moon-hwan Yong-woo Jin-su Jeong-woo Hyeon-gyu'), l: P('Kim Lee Park Choi Jung Kang Cho Yoon Jang Lim Han Oh Seo Shin Kwon Hwang Ahn Song Jeon Hong Yoo Ko Moon Yang Son Bae Baek Heo Nam Noh Ha Kwak Seong Cha Joo Woo Gu Min Ryu Na Jin Ji Eom') },
    turkish: { f: P('Arda Kerem Emre Burak Mert Can Ozan Hakan Cenk Cengiz Yusuf Kaan Orkun Barış Berkan Ferdi Zeki Ismail Salih Altay Uğurcan Merih Çağlar Abdülkerim Enes Okay Doğukan Kenan Semih Halil İrfan Oğuz Furkan Eren Batuhan Bertuğ Ahmet Mehmet Mustafa Serdar Tolga'), l: P('Yılmaz Kaya Demir Şahin Çelik Yıldız Yıldırım Öztürk Aydın Özdemir Arslan Doğan Kılıç Aslan Çetin Kara Koç Kurt Özkan Şimşek Polat Korkmaz Güler Erdoğan Güneş Tekin Aktaş Yalçın Bulut Keskin Ünal Karaca Bozkurt Turan Akın Kaplan Tosun Çalhanoğlu Ünder Söyüncü Kökçü Akgün Bardakcı Ayhan Elmalı Kahveci') },
    greek: { f: P('Giorgos Kostas Dimitris Nikos Giannis Christos Panagiotis Vasilis Thanasis Stelios Sotiris Kostas Andreas Manolis Lazaros Fotis Michalis Tasos Pantelis Anastasios Konstantinos Petros Orestis Christoforos Theodoros Spyros Alexandros Evangelos'), l: P('Papadopoulos Georgiou Dimitriou Nikolaou Konstantinidis Ioannidis Vasileiou Papadakis Karagiannis Makris Pappas Oikonomou Antoniou Christodoulou Alexiou Mavropanos Tsimikas Bakasetas Masouras Pelkas Kourbelis Mantalos Vlachodimos Siopis Fountas Limnios Douvikas Giakoumakis Pavlidis Hatzidiakos Tzolis Kostoulas Retsos Zeca Rota Baldock') },
  };
  const NATION_REGION = {
    ENG: 'english', SCO: 'english', WAL: 'english', IRL: 'english', USA: 'english', CAN: 'english', AUS: 'english',
    ESP: 'spanish', ARG: 'spanish', URU: 'spanish', COL: 'spanish', CHI: 'spanish', ECU: 'spanish', MEX: 'spanish',
    BRA: 'portuguese', POR: 'portuguese', ITA: 'italian', GER: 'german', AUT: 'german', SUI: 'german', FRA: 'french', BEL: 'french',
    NED: 'dutch', DEN: 'nordic', NOR: 'nordic', SWE: 'nordic', POL: 'slavic', CRO: 'slavic', SRB: 'slavic', UKR: 'slavic', CZE: 'slavic',
    SEN: 'african', NGA: 'african', GHA: 'african', CIV: 'african', MAR: 'arabic', EGY: 'arabic', KSA: 'arabic', IRQ: 'arabic',
    JPN: 'japanese', KOR: 'korean', TUR: 'turkish', GRE: 'greek',
  };

  // Positions: GK, DF, MF, FW. Ageing curves differ: keepers peak late and fade slowly, forwards peak early and fade fast.
  const CURVE = { GK: { peak: [27, 34], fade: [0.6, 1.8], retire: 38 }, DF: { peak: [25, 31], fade: [1, 2.6], retire: 35 }, MF: { peak: [24, 30], fade: [1, 2.8], retire: 35 }, FW: { peak: [23, 29], fade: [1.5, 3.6], retire: 34 } };
  const OUT_OF_POSITION = { GK: { GK: 0, DF: 25, MF: 30, FW: 30 }, DF: { GK: 30, DF: 0, MF: 7, FW: 12 }, MF: { GK: 30, DF: 7, MF: 0, FW: 6 }, FW: { GK: 30, DF: 12, MF: 6, FW: 0 } };
  const SHAPE = ['GK', 'DF', 'DF', 'DF', 'DF', 'DF', 'DF', 'DF', 'DF', 'MF', 'MF', 'MF', 'MF', 'MF', 'MF', 'MF', 'MF', 'FW', 'FW', 'FW', 'FW', 'FW', 'GK', 'GK'];

  function make(rnd) {
    const pick = arr => arr[Math.floor(rnd() * arr.length)];
    const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    let seq = 0;
    function name(nat, used) {
      const pool = NAMES[NATION_REGION[nat] || 'english'];
      for (let k = 0; k < 20; k++) { const nm = `${pick(pool.f)} ${pick(pool.l)}`; if (!used || !used.has(nm)) { if (used) used.add(nm); return nm; } }
      return `${pick(pool.f)} ${pick(pool.l)}`;
    }
    function look(nat) {
      const region = NATION_REGION[nat] || 'english';
      const skin = region === 'african' ? 3 + Math.floor(rnd() * 3) : ['arabic', 'turkish', 'portuguese', 'spanish'].includes(region) ? 1 + Math.floor(rnd() * 3) : ['japanese', 'korean'].includes(region) ? 1 : Math.floor(rnd() * 3);
      return { skin, hair: 1 + Math.floor(rnd() * 6), hairColor: Math.floor(rnd() * 4), beard: rnd() < 0.55 ? 0 : 1 + Math.floor(rnd() * 4), glasses: 0, outfit: 1, outfitColor: 0 };
    }
    function player(pos, q, age, nat, used) {
      const rating = clamp(Math.round(q + gauss() * 4 - (age < 21 ? (21 - age) * 2.5 : 0)), 25, 95);
      const pot = clamp(age < 24 ? rating + Math.round(3 + rnd() * 14) : rating, rating, 97);
      return { id: 'p' + Date.now().toString(36) + (seq++).toString(36), name: name(nat, used), nat, pos, age, rating, pot, look: look(nat) };
    }
    // A squad of about 24 around the club's quality, mostly from its own country.
    function generate(q, country, nations, used) {
      // Each squad has its own make-up: some are deep in attack, others in defence or midfield.
      const nd = 6 + Math.floor(rnd() * 4), nm = 6 + Math.floor(rnd() * 4), nf = 4 + Math.floor(rnd() * 3);
      const shape = ['GK', ...Array(nd).fill('DF'), ...Array(nm).fill('MF'), ...Array(nf).fill('FW'), 'GK', 'GK'];
      const firstXI = new Set(['GK', 'DF0', 'DF1', 'DF2', 'DF3', 'MF0', 'MF1', 'MF2', 'MF3', 'FW0', 'FW1']); const seen = {};
      const players = shape.map((pos, k) => {
        const idx = seen[pos] = (seen[pos] ?? -1) + 1; const starter = firstXI.has(pos === 'GK' ? (idx === 0 ? 'GK' : 'x') : pos + idx);
        const nat = rnd() < 0.62 ? country : pick(nations);
        const age = k === shape.length - 1 ? 18 + Math.floor(rnd() * 3) : 19 + Math.floor(rnd() * 15);
        return player(pos, starter ? q + 1.5 : q - 3, age, nat, used);
      });
      return players;
    }
    function generateOld(q, country, nations, used) {
      const players = SHAPE.map((pos, k) => {
        const nat = rnd() < 0.62 ? country : pick(nations);
        const age = k === 22 ? 18 + Math.floor(rnd() * 3) : 19 + Math.floor(rnd() * 15);
        return player(pos, k < 11 ? q + 1.5 : q - 3, age, nat, used);
      });
      return players;
    }
    // One year of ageing. Returns { retired, youth } so the caller can report it.
    function ageSquad(players, q, country, nations, used) {
      const retired = [];
      players.forEach(p => {
        p.age += 1; const c = CURVE[p.pos];
        if (p.age < c.peak[0]) p.rating = Math.min(p.pot, p.rating + Math.round(1 + rnd() * 4));
        else if (p.age <= c.peak[1]) p.rating += Math.round(gauss());
        else p.rating -= Math.round(c.fade[0] + rnd() * (c.fade[1] - c.fade[0]));
        p.rating = clamp(p.rating, 25, 97);
        if (p.age >= c.retire + 4 || (p.age >= c.retire && rnd() < 0.45)) retired.push(p);
      });
      const kept = players.filter(p => !retired.includes(p));
      const youth = [];
      retired.forEach(r => { const y = player(r.pos, q - 2, 17 + Math.floor(rnd() * 2), rnd() < 0.75 ? country : pick(nations), used); y.pot = clamp(q + Math.round(gauss() * 5 + 4), y.rating, 97); youth.push(y); });
      return { players: [...kept, ...youth], retired, youth };
    }
    // Formation slots in order: GK, defenders, midfielders, forwards.
    function slots(shape) { return ['GK', ...Array(shape.def).fill('DF'), ...Array(shape.mid).fill('MF'), ...Array(shape.att).fill('FW')]; }
    const eff = (p, role) => p.rating - OUT_OF_POSITION[p.pos][role];
    // Greedy best XI for the formation: fill the scarcest roles first.
    function bestXI(players, shape) {
      const roles = slots(shape); const left = [...players]; const xi = Array(roles.length).fill(null);
      const order = roles.map((r, k) => k).sort((a, b) => ({ GK: 0, FW: 1, DF: 2, MF: 3 }[roles[a]] - { GK: 0, FW: 1, DF: 2, MF: 3 }[roles[b]]));
      order.forEach(k => { let bi = -1, bv = -Infinity; left.forEach((p, j) => { const v = eff(p, roles[k]); if (v > bv) { bv = v; bi = j; } }); xi[k] = left[bi].id; left.splice(bi, 1); });
      return xi;
    }
    function xiStats(players, xi, shape) {
      const roles = slots(shape); const byId = Object.fromEntries(players.map(p => [p.id, p]));
      const vals = xi.map((id, k) => (byId[id] ? eff(byId[id], roles[k]) : 30));
      const avg = arr => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);
      const unit = r => avg(vals.filter((v, k) => roles[k] === r || (r === 'DF' && roles[k] === 'GK')));
      return { avg: avg(vals), def: unit('DF'), mid: unit('MF'), att: unit('FW'), roles };
    }
    return { generate, ageSquad, bestXI, xiStats, slots, eff, name, player };
  }
  window.DUGOUT_SQUAD = { make, NAMES, NATION_REGION, CURVE };
})();
