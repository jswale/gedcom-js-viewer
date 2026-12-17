/* Required : GedcomToolbox */
/* Required : GedcomConst */
/* Required : GedcomLang */
var GedcomParser = Class.create();
GedcomParser.prototype = {

	// Variables privées
	DATAS : null,

	initialize : function() {
	},

	load : function(file) {
		log.info();
		log.info("Parser::Loading " + file);
		// XHR natif : Ajax.Request ne donne pas les octets bruts
		var xhr = new XMLHttpRequest();
		xhr.open("GET", file);
		xhr.responseType = "arraybuffer";
		xhr.onload = function() {
			// status 0 : fichier ouvert en file://
			if (xhr.status != 200 && xhr.status != 0) {
				log.error("Parser::load " + file + " -> " + xhr.status);
				return;
			}
			log.debug("loading ok");
			this.parse(GedcomParser.decode(new Uint8Array(xhr.response)));
		}.bind(this);
		xhr.send();
	},

	node : function(type, value, level) {
		return {
			value : value,
			type : type,
			level : level,
			childs : []
		};
	},

	parse : function(gedcom) {
		// gardé pour réafficher dans une autre langue
		this.source = gedcom;
		var lines = gedcom.match(/[^\r\n]+/g);
		log.debug(lines.length + " lines extracted");

		// Create root node
		var data = this.node(null, null);

		// Initialise parents
		var parents = [data];

		// Previous node level
		var _level = null;

		$A(lines).each(function(line, i) {
					var current = this.extract(line, i);

					// Erreur de traitement de la ligne
					if (null == current) {
						return;
					}

					// Réduction de la liste des parents
					if (null != _level && current.level <= _level) {
						$R(current.level, _level).each(function() {
									parents.pop();
								}, this);
					}

					// Recherche du dernier parent
					parent = parents[parents.length - 1];

					if (current.ident == GedcomConst.indicator.append || current.ident == GedcomConst.indicator.newLine) {
						node = parent;
						var key = (node.level == 0) ? "text" : "value";

						var v = current.value || "";
						if (Object.isUndefined(node[key])) {
							node[key] = v;
						} else {
							node[key] += (current.ident == GedcomConst.indicator.newLine ? "<br/>" : "") + v;
						}

					} else {
						// Nouveau noeud
						var node = this.node(current.ident, current.value, current.level);

						// Note dont le texte commence sur la ligne "0 @N1@ NOTE ..."
						var inline = current.level == 0 && /^NOTE (.*)/.exec(current.value || "");
						if (inline) {
							node.value = GedcomConst.indicator.note;
							node.text = inline[1];
						}

						// Ajout du nouveau noeud au parent
						parent.childs.push(node);
					}

					// Ajout du dernier noeud en tant que parent
					parents.push(node);

					// Mémorisation du niveau du noeud
					_level = current.level;
				}, this);

		// Les espaces de fin ne sont retirés qu'après concaténation des CONC
		var trim = function(n) {
			if (n.value) {
				n.value = n.value.trim();
			}
			if (n.text) {
				n.text = n.text.trim();
			}
			n.childs.each(trim);
		};
		trim(data);

		// analyze
		this.analyze(data);
	},

	extract : function(line, i) {
		var result = line.replace(/^\s+/, "").match(/(\d) ([^ ]*) ?(.*)?/);
		// Ligne non conforme
		if (null == result) {
			return null;
		}
		result.shift();

		result = result.compact();
		return {
			level : result[0],
			ident : result[1].trim(),
			value : result[2]
		};
	},

	getData : function(id) {
		return this.DATAS.get(id);
	},

	analyze : function(data) {
		log.info();
		log.info("Parser::Extraction :");

		this.DATAS = $H();
		(data.childs || []).each(function(child, i) {
					try {

						var data = null;

						if (GedcomConst.indicator.personne == child.value) {
							data = new Personne(child);
						} else if (GedcomConst.indicator.famille == child.value) {
							data = new Famille(child);
						} else if (GedcomConst.indicator.source == child.value) {
							data = new Source(child);
						} else if (GedcomConst.indicator.note == child.value) {
							data = new Note(child);
						} else {
							log.warn("Parser::analyze -> unknow -> " + GedcomToolbox.escape(child.type
									+ (child.value ? ' (' + child.value + ')' : '')));
						}

						if (data) {
							this.DATAS.set(child.type, data);
						}

					} catch (e) {
						log.error("Parser::analyze -> each", e);
					}
				}, this);

		log.debug(this.DATAS.size() + " bloc chargés");

		// Post traitement
		var options = [];
		[GedcomConst.indicator.personne, GedcomConst.indicator.famille].each(function(type) {
					try {
						log.debug("Parser::analyze -> inject for " + type);
						this.DATAS.each(function(pair) {
									if (pair.value.type != type) {
										return;
									}
									try {
										if (Object.isFunction(pair.value.inject)) {
											pair.value.inject(this);
										}
										if (pair.value.type == GedcomConst.indicator.personne && pair.value.isPublic()) {
											options.push({
														text : pair.value.getDisplayName(GedcomLang.$.viewer.multipleNameSeparator),
														value : pair.value.id,
											sortKey : pair.value.getValue("sortKey") || "" 
													});
										}
									} catch (e) {
										log.error("Parser::analyze -> inject", e);
									}
								}, this);
					} catch (e) {
						log.error("Parser::inject -> each", e);
					}
				}, this);

		options.sort(function(a, b) {
					return a.sortKey.localeCompare(b.sortKey);
				});
		GedcomIHM.fillQuickValues(options);

		var hash = location.hash.slice(1);
		GedcomToolbox.restore(this.getData(hash) ? hash : null);

	}
};

// Caractères ANSEL non combinants (dont extensions GEDCOM)
GedcomParser.ANSEL_CHARS = {
	0x8D : "\u200D", 0x8E : "\u200C", 0xA1 : "Ł", 0xA2 : "Ø", 0xA3 : "Đ", 0xA4 : "Þ",
	0xA5 : "Æ", 0xA6 : "Œ", 0xA7 : "ʹ", 0xA8 : "·", 0xA9 : "♭", 0xAA : "®",
	0xAB : "±", 0xAC : "Ơ", 0xAD : "Ư", 0xAE : "ʼ", 0xB0 : "ʻ", 0xB1 : "ł",
	0xB2 : "ø", 0xB3 : "đ", 0xB4 : "þ", 0xB5 : "æ", 0xB6 : "œ", 0xB7 : "ʺ",
	0xB8 : "ı", 0xB9 : "£", 0xBA : "ð", 0xBC : "ơ", 0xBD : "ư", 0xBE : "□",
	0xBF : "■", 0xC0 : "°", 0xC1 : "ℓ", 0xC2 : "℗", 0xC3 : "©", 0xC4 : "♯",
	0xC5 : "¿", 0xC6 : "¡", 0xC7 : "ß", 0xC8 : "€", 0xCF : "ß"
};

// Diacritiques ANSEL : placés AVANT la lettre, contrairement à Unicode
GedcomParser.ANSEL_MARKS = {
	0xE0 : "\u0309", 0xE1 : "\u0300", 0xE2 : "\u0301", 0xE3 : "\u0302", 0xE4 : "\u0303", 0xE5 : "\u0304",
	0xE6 : "\u0306", 0xE7 : "\u0307", 0xE8 : "\u0308", 0xE9 : "\u030C", 0xEA : "\u030A", 0xEB : "\uFE20",
	0xEC : "\uFE21", 0xED : "\u0315", 0xEE : "\u030B", 0xEF : "\u0310", 0xF0 : "\u0327", 0xF1 : "\u0328",
	0xF2 : "\u0323", 0xF3 : "\u0324", 0xF4 : "\u0325", 0xF5 : "\u0333", 0xF6 : "\u0332", 0xF7 : "\u0326",
	0xF8 : "\u031C", 0xF9 : "\u032E", 0xFA : "\uFE22", 0xFB : "\uFE23", 0xFC : "\u0338", 0xFE : "\u0313"
};

GedcomParser.decode = function(bytes) {
	if (bytes[0] == 0xFF && bytes[1] == 0xFE) {
		return new TextDecoder("utf-16le").decode(bytes);
	}
	if (bytes[0] == 0xFE && bytes[1] == 0xFF) {
		return new TextDecoder("utf-16be").decode(bytes);
	}
	try {
		// ASCII et UTF-8, même si l'en-tête annonce autre chose
		return new TextDecoder("utf-8", { fatal : true }).decode(bytes);
	} catch (e) {
		var latin = new TextDecoder("windows-1252").decode(bytes);
		if (!/[\r\n]\s*1 CHAR ANSEL/.test(latin)) {
			return latin;
		}
	}
	var out = "", marks = "";
	for (var i = 0; i < bytes.length; i++) {
		var b = bytes[i];
		if (GedcomParser.ANSEL_MARKS[b]) {
			marks += GedcomParser.ANSEL_MARKS[b];
		} else {
			out += (b < 0x80 ? String.fromCharCode(b) : GedcomParser.ANSEL_CHARS[b] || "\uFFFD") + marks;
			marks = "";
		}
	}
	return out.normalize("NFC");
};

GedcomParser.getChild = function(n, type, value) {
	if (null == n) {
		return null;
	}
	var v = (n.childs || []).find(function(c) {
				return c.type == type;
			});
	if (v && value) {
		v = v.value;
	}
	return v;
};

GedcomParser.getChilds = function(n, type, value) {
	var res = [];
	(n.childs || []).each(function(c) {
				if (c.type == type) {
					if (value) {
						res.push(c.value);
					} else {
						res.push(c);
					}
				}
			});
	return res;
};

GedcomParser.extractDateAndPlace = function(n) {
	if (null == n) {
		return null;
	}
	return {
		value : n.value,
		date : this.getChild(n, "DATE", true),
		place : this.getChild(n, "PLAC", true),
		address : this.getChild(n, "ADDR", true),
		age : this.getChild(n, "AGE", true),
		source : this.getChild(n, "SOUR", true),
		notes : this.getChilds(n, "NOTE", true)
	};
};