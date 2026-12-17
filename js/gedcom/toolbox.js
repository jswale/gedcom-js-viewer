/* Required : GedcomConst */
/* Required : GedcomLang */
var GedcomToolbox = {

	idSeed : 100,

	id : function(prefix) {
		return (prefix || "") + ++this.idSeed;
	},

	// Toute valeur issue du fichier GEDCOM passe ici avant insertion HTML.
	// Les <br/> ajoutés par le parser (CONT) sont conservés.
	escape : function(s) {
		if (null == s) {
			return "";
		}
		var entities = { "&" : "&amp;", "<" : "&lt;", ">" : "&gt;", '"' : "&quot;", "'" : "&#39;" };
		return String(s).replace(/[&<>"']/g, function(c) {
					return entities[c];
				}).replace(/&lt;br\/&gt;/g, "<br/>");
	},

	// Date GEDCOM ("ABT 1930", "31 DEC 1965") dans la langue courante.
	// Le texte libre entre parenthèses et les autres calendriers restent tels quels.
	formatDate : function(date) {
		if (!date) {
			return date;
		}
		var d = GedcomLang.$.dates;
		var codes = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
		var month = function(code) {
			return d.months[codes.indexOf(code.toUpperCase())];
		};
		var months = "(" + codes.join("|") + ")";

		return String(date).split(/(\([^)]*\))/).map(function(part, i) {
					if (i % 2) {
						return part;
					}
					return part.replace(/@#DGREGORIAN@ ?/i, "").replace(/B\.C\./g, d.BC)
							.replace(new RegExp("\\b(\\d{1,2}) " + months + "\\b", "gi"), function(all, day, code) {
										return (day == 1 ? d.first : Number(day) + d.suffix) + " " + month(code);
									}).replace(new RegExp("\\b" + months + "\\b", "gi"), month)
							.replace(/\b(ABT|CAL|EST|BEF|AFT|BET|AND|FROM|TO|INT)\b/g, function(word) {
										return d[word];
									});
				}).join("");
	},

	// Avec la préposition d'une fiche : "le 3 mai 1900", "en 1900", "vers 1900"
	formatEventDate : function(date) {
		var d = GedcomLang.$.dates;
		var prefix = "";
		if (/^\d{1,2} (JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\b/i.test(date)) {
			prefix = d.on + " ";
		} else if (/^((JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC) )?\d{3,4}\b/i.test(date)) {
			prefix = d["in"] + " ";
		}
		return prefix + this.formatDate(date);
	},

	getSexeImage : function(s) {
		switch (s) {
			case "M" :
				return "male.svg";
			case "F" :
				return "female.svg";
			default :
				return "unknown.svg";
		}
	},

	getQueryParameter : function(parameterName) {
		var queryString = window.top.location.search.substring(1);
		var parameterName = parameterName + "=";
		if (queryString.length > 0) {
			begin = queryString.indexOf(parameterName);
			if (begin != -1) {
				begin += parameterName.length;
				end = queryString.indexOf("&", begin);
				if (end == -1) {
					end = queryString.length;
				}
				return unescape(queryString.substring(begin, end));
			}
		}
		return null;
	},

	displayAddress : function(id) {
		var o = $("map" + id);
		if (o.visible()) {
			o.hide();
			$("mapLink" + id).update(GedcomLang.$.plugins.helper.dateAndPlace.displayMap);
		} else {
			if (o.src == "") {
				var q = $(id).innerHTML.replace(new RegExp("<br\/?>", "g"), " ").unescapeHTML();
				o.src = "https://maps.google.fr/maps?q=" + encodeURIComponent(q) + "&output=embed";
			}
			o.show();
			$("mapLink" + id).update(GedcomLang.$.plugins.helper.dateAndPlace.hideMap);
		}
	},

	// Retour, avant, rechargement : réaffiche l'arbre puis la fiche qui était ouverte
	restore : function(id) {
		var state = window.history.state;
		var detail = state && state.detail && parser.getData(state.detail);
		GedcomToolbox.show(id);
		if (detail) {
			viewer.openDetail(detail);
		}
	},

	show : function(id) {
		var first = function(type) {
			var pair = parser.DATAS.find(function(d) {
						return d.value.type == type;
					});
			return pair && pair[0];
		};
		// un ?root= absent du fichier chargé est ignoré
		var root = GedcomToolbox.getQueryParameter(GedcomConst.QUERY_PARAM);
		var query = id || (root && parser.getData(root) ? root : null)
				|| first(GedcomConst.indicator.famille) || first(GedcomConst.indicator.personne);

		var p = parser.getData(query);
		if (!p) {
			return;
		}
		viewer.setRoot(p);

		switch (p.type) {
			case GedcomConst.indicator.personne :
				viewer.openDetail(p);
				break;

			case GedcomConst.indicator.famille :
				viewer.closeDetail();
				break;
		}
	}

};

var log = {

	debug : function(t) {
		if (GedcomConst.logLevel <= GedcomConst.logLevels.DEBUG) {
			this.display(GedcomConst.logLevels.DEBUG, t);
		}
	},
	info : function(t) {
		if (GedcomConst.logLevel <= GedcomConst.logLevels.INFO) {
			this.display(GedcomConst.logLevels.INFO, t);
		}
	},
	warn : function(t) {
		if (GedcomConst.logLevel <= GedcomConst.logLevels.WARN) {
			this.display(GedcomConst.logLevels.WARN, t);
		}
	},
	error : function(t, error) {
		if (GedcomConst.logLevel <= GedcomConst.logLevels.ERROR) {
			this.display(GedcomConst.logLevels.ERROR, t);
		}
		console.log(error);
	},

	display : function log(level, t) {
		if(!GedcomConst.SHOW_LOG) {
			return;
		}

		if (Object.isFunction(t)) {
			t = t();
		}
		var c = "&#160;";
		if (null != t) {

			// Calcul de la date;
			var d = new Date();
			var dts = [2, 2, 2, 3];
			var dt = [d.getHours(), d.getMinutes(), d.getSeconds(), d.getMilliseconds()].collect(function(v, i) {
						v = v.toString();
						return $R(v.length, dts[i], true).collect(function() {
									return "0";
								}).join("") + v;
					}, this).join(":");

			var lt;
			switch (level) {
				case GedcomConst.logLevels.DEBUG :
					lt = "DEBUG";
					break;
				case GedcomConst.logLevels.INFO :
					lt = "INFO";
					break;
				case GedcomConst.logLevels.WARN :
					lt = "WARN";
					break;
				case GedcomConst.logLevels.ERROR :
					lt = "ERROR";
					break;
			}

			//
			c = "[" + dt + "]&#160;[" + lt + "]&#160;" + t;
		}
		$(GedcomConst.id.LOG_ID).appendChild(new Element("div").addClassName(lt).update(c));
	}
};